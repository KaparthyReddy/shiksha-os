import type { FastifyInstance } from "fastify";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { questionSchema } from "@shiksha/shared";
import { questions } from "@shiksha/db";
import { authenticate } from "../../core/auth";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { writeAudit } from "../../core/audit";
import { AppError } from "../../core/errors";
import { loadReportCard } from "../reports/service";
import { requireStudentAccess } from "../reports/routes";
import { ollama } from "./instance";
import { clampRemark, cleanAnswer, parseDrafts, shuffleDraft } from "./parse";
import { remarkFacts } from "./remark";

const staff = requireRole("admin", "teacher");
const LETTERS = "abcd";
const oneLine = (s: string) => s.replace(/\s+/g, " ").replace(/"/g, "'").trim();

const draftsBody = z.object({
  subject: z.string().trim().min(1).max(80),
  topic: z.string().trim().min(2).max(200),
  count: z.number().int().min(1).max(8).default(5),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  level: z.string().trim().max(80).optional(),
});

const acceptBody = z.object({
  subject: z.string().trim().min(1).max(80),
  topic: z.string().trim().max(120).optional(),
  marks: z.number().positive().max(100).default(4),
  negativeMarks: z.number().min(0).max(100).default(1),
  drafts: z
    .array(
      z.object({
        body: z.string().trim().min(1).max(5000),
        options: z.array(z.string().trim().min(1).max(1000)).length(4),
        correctIndex: z.number().int().min(0).max(3),
      }),
    )
    .min(1)
    .max(10),
});

const remarkBody = z.object({ studentId: z.string().uuid() });

const doubtBody = z
  .object({
    subject: z.string().trim().max(80).optional(),
    messages: z
      .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }))
      .min(1)
      .max(8),
  })
  .refine((b) => b.messages.length === 0 || b.messages[b.messages.length - 1]!.role === "user", {
    message: "The last message must be the student's question",
    path: ["messages"],
  })
  .refine((b) => b.messages.reduce((s, m) => s + m.content.length, 0) <= 8000, {
    message: "The conversation is too long. Start a new one.",
    path: ["messages"],
  });

const DRAFT_SYSTEM = [
  "You write multiple-choice questions for exam preparation.",
  'Reply with JSON only, shaped exactly like this: {"questions":[{"question":"...","options":["...","...","...","..."],"correct_index":0,"explanation":"..."}]}.',
  "Every question has exactly 4 options and exactly one correct option. correct_index is the 0-based position of the correct option.",
  "Questions must be self-contained, unambiguous and factually correct, with plausible wrong options.",
  'Do not use "all of the above" or "none of the above". Do not put letters or numbers in front of options.',
].join(" ");

const REMARK_SYSTEM = [
  "You write short, warm, honest remarks for a student's report card, in 2 to 3 sentences and at most 280 characters.",
  "Use only the facts you are given. Do not invent exams, scores, reasons or promises.",
  "Mention one strength and one thing to work on if the facts show them.",
  "Plain text only. No greeting, no sign-off, no emojis, no quotation marks.",
].join(" ");

function doubtSystem(subject: string | undefined) {
  return [
    "You are a patient tutor helping a student at a coaching institute in India.",
    "Explain step by step in simple language, and show the working for maths and science.",
    "If a question is ambiguous, say what you are assuming. If you are not sure, say so instead of guessing.",
    "Do not complete graded assignments for the student. Guide them toward the answer instead.",
    "Keep answers under 350 words. Plain text only: no headings, short paragraphs, numbered steps.",
    subject ? `The subject is ${oneLine(subject)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export async function aiRoutes(app: FastifyInstance) {
  // ======================= Is the AI helper ready? =======================
  app.get("/ai/status", { preHandler: authenticate }, async () => ollama.status());

  // ======================= Question drafts (nothing is saved here) =======================
  app.post(
    "/ai/question-drafts",
    { preHandler: staff, config: { rateLimit: { max: 8, timeWindow: "1 minute" } } },
    async (req) => {
      const body = draftsBody.parse(req.body);
      const level = body.level ? ` The students are preparing for ${oneLine(body.level)}.` : "";
      const prompt = `Write ${body.count} ${body.difficulty} multiple-choice questions on the topic "${oneLine(body.topic)}" in the subject "${oneLine(body.subject)}".${level}`;

      const out = await ollama.chat({
        purpose: "questions",
        system: DRAFT_SYSTEM,
        messages: [{ role: "user", content: prompt }],
        json: true,
        temperature: 0.6,
        maxTokens: Math.min(2600, 260 * body.count + 200),
      });

      const { drafts, dropped } = parseDrafts(out.text, body.count);
      if (drafts.length === 0) {
        throw new AppError(502, "ai_bad_output", "The AI helper didn't return usable questions. Try again, or try a narrower topic.");
      }
      const shuffled = drafts.map((d) => shuffleDraft(d, randomInt(1, 2_147_483_647)));

      const { tenantId, userId } = req.auth!;
      await inTenant(req, (tx) =>
        writeAudit(tx, tenantId, {
          actorId: userId,
          action: "ai.question_drafts",
          entity: "ai",
          payload: { requested: body.count, returned: shuffled.length, model: out.model },
        }),
      );
      return { drafts: shuffled, dropped, model: out.model };
    },
  );

  // Saves the drafts a teacher reviewed, all together or not at all.
  app.post(
    "/ai/question-drafts/accept",
    { preHandler: staff, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const body = acceptBody.parse(req.body);
      const { tenantId, userId } = req.auth!;
      const parsed = body.drafts.map((d) =>
        questionSchema.parse({
          subject: body.subject,
          topic: body.topic || undefined,
          type: "single_choice",
          body: d.body,
          options: d.options.map((text, i) => ({ id: LETTERS.charAt(i), text })),
          correct: [LETTERS.charAt(d.correctIndex)],
          marks: body.marks,
          negativeMarks: body.negativeMarks,
        }),
      );

      await inTenant(req, async (tx) => {
        await tx.insert(questions).values(
          parsed.map((q) => ({
            tenantId,
            subject: q.subject,
            topic: q.topic,
            type: q.type,
            body: q.body,
            options: q.options ?? null,
            correct: q.correct,
            marks: q.marks,
            negativeMarks: q.negativeMarks,
            createdBy: userId,
          })),
        );
        await writeAudit(tx, tenantId, {
          actorId: userId,
          action: "ai.question_drafts_accepted",
          entity: "ai",
          payload: { saved: parsed.length, subject: body.subject },
        });
      });
      return reply.status(201).send({ saved: parsed.length });
    },
  );

  // ======================= Report-card remark =======================
  app.post(
    "/ai/report-remark",
    { preHandler: staff, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req) => {
      const { studentId } = remarkBody.parse(req.body);
      const { tenantId, userId } = req.auth!;

      // Read the data first, then talk to the model outside the transaction (it can take a while).
      const facts = await inTenant(req, async (tx) => {
        await requireStudentAccess(tx, req.auth!, studentId);
        const card = await loadReportCard(tx, tenantId, studentId);
        return card ? remarkFacts(card) : null;
      });
      if (facts === null) {
        throw new AppError(
          409,
          "not_enough_data",
          "There are no released exam results or attendance for this student yet, so there's nothing to base a remark on.",
        );
      }

      const out = await ollama.chat({
        purpose: "general",
        system: REMARK_SYSTEM,
        messages: [{ role: "user", content: `Write the remark from these facts:\n${facts}` }],
        temperature: 0.4,
        maxTokens: 160,
      });
      const remark = clampRemark(out.text);
      if (!remark) throw new AppError(502, "ai_bad_output", "The AI helper didn't return a remark. Try again.");

      await inTenant(req, (tx) =>
        writeAudit(tx, tenantId, { actorId: userId, action: "ai.report_remark", entity: "student", entityId: studentId, payload: { model: out.model } }),
      );
      return { remark, model: out.model };
    },
  );

  // ======================= Doubt solver (private: nothing is stored or logged) =======================
  app.post(
    "/ai/doubt",
    { preHandler: authenticate, config: { rateLimit: { max: 12, timeWindow: "1 minute" } } },
    async (req) => {
      const body = doubtBody.parse(req.body);
      const out = await ollama.chat({
        purpose: "general",
        system: doubtSystem(body.subject),
        messages: body.messages,
        temperature: 0.3,
        maxTokens: 700,
      });
      const answer = cleanAnswer(out.text);
      if (!answer) throw new AppError(502, "ai_bad_output", "The AI helper didn't return an answer. Try again.");
      return { answer, model: out.model };
    },
  );
}
