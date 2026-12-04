import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  assignments, batches, enrollments, files, students, submissions, users,
  eq, and, asc, desc, inArray, sql, type Tx,
} from "@shiksha/db";
import type { AuthContext } from "../../core/auth";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { writeAudit } from "../../core/audit";
import { badRequest, notFound } from "../../core/errors";
import { conflict, idParams } from "../../core/http";
import { requireBatchAccess, teacherBatchScope } from "../../core/batch-access";
import { requireBatchViewer } from "../../core/enrollment";
import { requireOwnFile } from "../files/own";
import { fileView } from "../files/view";
import { assignmentState, submissionDecision, validateScore } from "./rules";

const staff = requireRole("admin", "teacher");
const student = requireRole("student");

const createBody = z.object({
  batchId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  instructions: z.string().trim().max(5000).optional(),
  dueAt: z.string().datetime({ offset: true }),
  maxMarks: z.number().positive().max(1000).default(100),
  allowLate: z.boolean().default(false),
  attachmentFileId: z.string().uuid().optional(),
});
const listQuery = z.object({ batchId: z.string().uuid().optional() });
const gradeBody = z.object({
  studentId: z.string().uuid(),
  score: z.number(),
  feedback: z.string().trim().max(2000).optional(),
});
const submitBody = z.object({
  textAnswer: z.string().trim().max(10_000).optional(),
  fileId: z.string().uuid().optional(),
  keepFile: z.boolean().optional(),
});

async function assignmentForStaff(tx: Tx, auth: AuthContext, id: string) {
  const [row] = await tx
    .select({ a: assignments, batchName: batches.name })
    .from(assignments)
    .innerJoin(batches, eq(batches.id, assignments.batchId))
    .where(and(eq(assignments.id, id), teacherBatchScope(tx, auth)))
    .limit(1);
  if (!row) throw notFound("Assignment not found");
  return row;
}

async function maybeFileView(tx: Tx, tenantId: string, fileId: string | null) {
  if (!fileId) return null;
  const [f] = await tx.select().from(files).where(eq(files.id, fileId)).limit(1);
  return f ? fileView(f, tenantId) : null;
}

export async function assignmentRoutes(app: FastifyInstance) {
  // ======================= Staff =======================
  app.post("/assignments", { preHandler: staff }, async (req, reply) => {
    const body = createBody.parse(req.body);
    const auth = req.auth!;
    const created = await inTenant(req, async (tx) => {
      await requireBatchAccess(tx, auth, body.batchId);
      if (body.attachmentFileId) await requireOwnFile(tx, auth, body.attachmentFileId);
      const [a] = await tx
        .insert(assignments)
        .values({
          tenantId: auth.tenantId,
          batchId: body.batchId,
          title: body.title,
          instructions: body.instructions,
          dueAt: new Date(body.dueAt),
          maxMarks: body.maxMarks,
          allowLate: body.allowLate,
          attachmentFileId: body.attachmentFileId,
          createdBy: auth.userId,
        })
        .returning();
      await writeAudit(tx, auth.tenantId, {
        actorId: auth.userId, action: "assignment.create", entity: "assignment", entityId: a!.id, payload: { batchId: body.batchId },
      });
      return a;
    });
    return reply.status(201).send(created);
  });

  app.get("/assignments", { preHandler: staff }, async (req) => {
    const q = listQuery.parse(req.query);
    return inTenant(req, (tx) =>
      tx
        .select({
          id: assignments.id,
          title: assignments.title,
          batchId: assignments.batchId,
          batchName: batches.name,
          dueAt: assignments.dueAt,
          maxMarks: assignments.maxMarks,
          allowLate: assignments.allowLate,
          enrolled: sql<number>`(select count(*)::int from ${enrollments} e where e.batch_id = ${assignments.batchId})`,
          submitted: sql<number>`(select count(*)::int from ${submissions} s where s.assignment_id = ${assignments.id})`,
          graded: sql<number>`(select count(*)::int from ${submissions} s where s.assignment_id = ${assignments.id} and s.score is not null)`,
        })
        .from(assignments)
        .innerJoin(batches, eq(batches.id, assignments.batchId))
        .where(and(q.batchId ? eq(assignments.batchId, q.batchId) : undefined, teacherBatchScope(tx, req.auth!)))
        .orderBy(desc(assignments.dueAt))
        .limit(100),
    );
  });

  app.get("/assignments/:id", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const { a, batchName } = await assignmentForStaff(tx, auth, id);
      const attachment = await maybeFileView(tx, auth.tenantId, a.attachmentFileId);

      const rows = await tx
        .select({
          studentId: students.id,
          name: users.name,
          rollNo: students.rollNo,
          submissionId: submissions.id,
          textAnswer: submissions.textAnswer,
          fileId: files.id,
          fileName: files.originalName,
          fileMime: files.mime,
          fileSize: files.sizeBytes,
          submittedAt: submissions.submittedAt,
          late: submissions.late,
          score: submissions.score,
          feedback: submissions.feedback,
        })
        .from(enrollments)
        .innerJoin(students, eq(students.id, enrollments.studentId))
        .innerJoin(users, eq(users.id, students.userId))
        .leftJoin(submissions, and(eq(submissions.studentId, students.id), eq(submissions.assignmentId, id)))
        .leftJoin(files, eq(files.id, submissions.fileId))
        .where(eq(enrollments.batchId, a.batchId))
        .orderBy(asc(students.rollNo));

      return {
        id: a.id,
        title: a.title,
        instructions: a.instructions,
        batchId: a.batchId,
        batchName,
        dueAt: a.dueAt,
        maxMarks: a.maxMarks,
        allowLate: a.allowLate,
        attachment,
        roster: rows.map((r) => ({
          studentId: r.studentId,
          name: r.name,
          rollNo: r.rollNo,
          submitted: r.submissionId !== null,
          textAnswer: r.textAnswer,
          file: r.fileId
            ? fileView({ id: r.fileId, originalName: r.fileName!, mime: r.fileMime!, sizeBytes: r.fileSize! }, auth.tenantId)
            : null,
          submittedAt: r.submittedAt,
          late: r.late,
          score: r.score,
          feedback: r.feedback,
        })),
      };
    });
  });

  app.post("/assignments/:id/grade", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    const body = gradeBody.parse(req.body);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const { a } = await assignmentForStaff(tx, auth, id);
      const score = validateScore(body.score, a.maxMarks);
      if (score === null) throw badRequest(`The score must be a number from 0 to ${a.maxMarks}.`);

      const done = await tx
        .update(submissions)
        .set({ score, feedback: body.feedback ?? null, gradedBy: auth.userId, gradedAt: new Date() })
        .where(and(eq(submissions.assignmentId, id), eq(submissions.studentId, body.studentId)))
        .returning({ id: submissions.id });
      if (done.length === 0) throw notFound("This student hasn't submitted anything to grade.");

      await writeAudit(tx, auth.tenantId, {
        actorId: auth.userId, action: "assignment.grade", entity: "assignment", entityId: id, payload: { studentId: body.studentId, score },
      });
      return { ok: true, score };
    });
  });

  app.delete("/assignments/:id", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      await assignmentForStaff(tx, auth, id);
      const [n] = await tx.select({ n: sql<number>`count(*)::int` }).from(submissions).where(eq(submissions.assignmentId, id));
      if ((n?.n ?? 0) > 0) throw conflict("Students have already submitted work, so this assignment can't be deleted.");
      await tx.delete(assignments).where(eq(assignments.id, id));
      await writeAudit(tx, auth.tenantId, { actorId: auth.userId, action: "assignment.delete", entity: "assignment", entityId: id });
      return { ok: true };
    });
  });

  // ======================= Student =======================
  app.get("/me/assignments", { preHandler: student }, async (req) => {
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const { studentId } = await requireStudent(tx, auth);
      const rows = await tx
        .select({
          id: assignments.id,
          title: assignments.title,
          batchName: batches.name,
          dueAt: assignments.dueAt,
          maxMarks: assignments.maxMarks,
          allowLate: assignments.allowLate,
          submittedAt: submissions.submittedAt,
          late: submissions.late,
          score: submissions.score,
        })
        .from(assignments)
        .innerJoin(batches, eq(batches.id, assignments.batchId))
        .leftJoin(submissions, and(eq(submissions.assignmentId, assignments.id), eq(submissions.studentId, studentId)))
        .where(
          inArray(
            assignments.batchId,
            tx.select({ id: enrollments.batchId }).from(enrollments).where(eq(enrollments.studentId, studentId)),
          ),
        )
        .orderBy(desc(assignments.dueAt))
        .limit(100);
      const now = Date.now();
      return rows.map((r) => ({
        id: r.id,
        title: r.title,
        batchName: r.batchName,
        dueAt: r.dueAt,
        maxMarks: r.maxMarks,
        allowLate: r.allowLate,
        score: r.score,
        late: r.late,
        state: assignmentState({ nowMs: now, dueMs: r.dueAt.getTime(), hasSubmission: r.submittedAt !== null, graded: r.score !== null }),
      }));
    });
  });

  app.get("/me/assignments/:id", { preHandler: student }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const { a, batchName } = await studentAssignment(tx, auth, id);
      const { studentId } = await requireStudent(tx, auth);
      const [s] = await tx
        .select()
        .from(submissions)
        .where(and(eq(submissions.assignmentId, id), eq(submissions.studentId, studentId)))
        .limit(1);
      const now = Date.now();
      const graded = s?.score !== null && s?.score !== undefined;
      const decision = submissionDecision({ nowMs: now, dueMs: a.dueAt.getTime(), allowLate: a.allowLate, graded });
      return {
        id: a.id,
        title: a.title,
        instructions: a.instructions,
        batchName,
        dueAt: a.dueAt,
        maxMarks: a.maxMarks,
        allowLate: a.allowLate,
        state: assignmentState({ nowMs: now, dueMs: a.dueAt.getTime(), hasSubmission: !!s, graded }),
        canSubmit: decision.ok,
        attachment: await maybeFileView(tx, auth.tenantId, a.attachmentFileId),
        submission: s
          ? {
              textAnswer: s.textAnswer,
              file: await maybeFileView(tx, auth.tenantId, s.fileId),
              submittedAt: s.submittedAt,
              late: s.late,
              score: s.score,
              feedback: s.feedback,
            }
          : null,
      };
    });
  });

  app.put("/me/assignments/:id/submission", { preHandler: student }, async (req) => {
    const { id } = idParams.parse(req.params);
    const body = submitBody.parse(req.body);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const { a } = await studentAssignment(tx, auth, id);
      const { studentId } = await requireStudent(tx, auth);
      const [existing] = await tx
        .select()
        .from(submissions)
        .where(and(eq(submissions.assignmentId, id), eq(submissions.studentId, studentId)))
        .limit(1);

      const decision = submissionDecision({
        nowMs: Date.now(),
        dueMs: a.dueAt.getTime(),
        allowLate: a.allowLate,
        graded: existing?.score !== null && existing?.score !== undefined,
      });
      if (!decision.ok) {
        throw conflict(
          decision.reason === "graded"
            ? "This submission has been graded and can't be changed."
            : "The deadline has passed and this assignment doesn't accept late work.",
        );
      }

      let fileId: string | null = null;
      if (body.fileId) fileId = (await requireOwnFile(tx, auth, body.fileId)).id;
      else if (body.keepFile && existing?.fileId) fileId = existing.fileId;

      const text = body.textAnswer ? body.textAnswer : null;
      if (!text && !fileId) throw badRequest("Write an answer or attach a file.");

      const [row] = await tx
        .insert(submissions)
        .values({ tenantId: auth.tenantId, assignmentId: id, studentId, textAnswer: text, fileId, late: decision.late })
        .onConflictDoUpdate({
          target: [submissions.assignmentId, submissions.studentId],
          set: { textAnswer: text, fileId, submittedAt: new Date(), late: decision.late },
        })
        .returning();
      return { ok: true, late: row!.late, submittedAt: row!.submittedAt };
    });
  });
}

async function requireStudent(tx: Tx, auth: AuthContext) {
  const { studentId } = await requireBatchViewerForStudent(tx, auth);
  return { studentId };
}

async function requireBatchViewerForStudent(tx: Tx, auth: AuthContext): Promise<{ studentId: string }> {
  const [s] = await tx.select({ id: students.id }).from(students).where(eq(students.userId, auth.userId)).limit(1);
  if (!s) throw notFound("Not found");
  return { studentId: s.id };
}

/** An assignment a student may see: it belongs to a batch they're enrolled in. */
async function studentAssignment(tx: Tx, auth: AuthContext, id: string) {
  const [row] = await tx
    .select({ a: assignments, batchName: batches.name })
    .from(assignments)
    .innerJoin(batches, eq(batches.id, assignments.batchId))
    .where(eq(assignments.id, id))
    .limit(1);
  if (!row) throw notFound("Assignment not found");
  await requireBatchViewer(tx, auth, row.a.batchId);
  return row;
}
