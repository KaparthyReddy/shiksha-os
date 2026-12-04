import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  batches, chapters, courses, enrollments, files, lessonProgress, lessons, students, users,
  eq, and, asc, inArray, sql, type Tx,
} from "@shiksha/db";
import { authenticate, type AuthContext } from "../../core/auth";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { writeAudit } from "../../core/audit";
import { badRequest, notFound } from "../../core/errors";
import { idParams } from "../../core/http";
import { studentIdOf } from "../../core/people";
import { requireBatchAccess } from "../../core/batch-access";
import { requireBatchViewer } from "../../core/enrollment";
import { requireOwnFile } from "../files/own";
import { FILE_TTL, VIDEO_TTL, fileView } from "../files/view";
import { computeProgress } from "./calc";

const staff = requireRole("admin", "teacher");
const student = requireRole("student");

const chapterBody = z.object({ title: z.string().trim().min(2).max(160) });

const lessonBody = z
  .object({
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(1000).optional(),
    kind: z.enum(["video", "document", "link"]),
    fileId: z.string().uuid().optional(),
    url: z.string().trim().max(500).optional(),
    durationSeconds: z.number().int().min(1).max(86_400).optional(),
  })
  .superRefine((v, ctx) => {
    const bad = (message: string, field: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: [field] });
    if (v.kind === "link") {
      if (!v.url) return bad("Enter the link.", "url");
      let ok = false;
      try {
        const u = new URL(v.url);
        ok = u.protocol === "https:" || u.protocol === "http:";
      } catch {
        ok = false;
      }
      if (!ok) bad("Links must be full web addresses starting with http:// or https://", "url");
    } else if (!v.fileId) {
      bad("Upload a file first.", "fileId");
    }
  });

const progressBody = z.object({
  positionSeconds: z.number().min(0).max(86_400).default(0),
  durationSeconds: z.number().min(0).max(86_400).default(0),
  completed: z.boolean().optional(),
});

async function chapterForStaff(tx: Tx, auth: AuthContext, chapterId: string) {
  const [c] = await tx.select().from(chapters).where(eq(chapters.id, chapterId)).limit(1);
  if (!c) throw notFound("Chapter not found");
  await requireBatchAccess(tx, auth, c.batchId);
  return c;
}

async function lessonContext(tx: Tx, lessonId: string) {
  const [row] = await tx
    .select({ lesson: lessons, batchId: chapters.batchId, chapterTitle: chapters.title })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .where(eq(lessons.id, lessonId))
    .limit(1);
  if (!row) throw notFound("Lesson not found");
  return row;
}

export async function contentRoutes(app: FastifyInstance) {
  // ======================= The batches a student is in =======================
  app.get("/me/batches", { preHandler: student }, async (req) =>
    inTenant(req, async (tx) => {
      const sid = await studentIdOf(tx, req.auth!.userId);
      return tx
        .select({ id: batches.id, name: batches.name, courseName: courses.name })
        .from(enrollments)
        .innerJoin(batches, eq(batches.id, enrollments.batchId))
        .innerJoin(courses, eq(courses.id, batches.courseId))
        .where(eq(enrollments.studentId, sid))
        .orderBy(asc(batches.name));
    }),
  );

  // ======================= Chapters and lessons of a batch =======================
  app.get("/batches/:id/content", { preHandler: authenticate }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      await requireBatchViewer(tx, auth, id);
      const [batch] = await tx.select({ id: batches.id, name: batches.name }).from(batches).where(eq(batches.id, id)).limit(1);
      if (!batch) throw notFound("Batch not found");

      const chs = await tx
        .select()
        .from(chapters)
        .where(eq(chapters.batchId, id))
        .orderBy(asc(chapters.position), asc(chapters.createdAt));

      const ls =
        chs.length === 0
          ? []
          : await tx
              .select({
                lesson: lessons,
                fileName: files.originalName,
                fileSize: files.sizeBytes,
                fileMime: files.mime,
              })
              .from(lessons)
              .leftJoin(files, eq(files.id, lessons.fileId))
              .where(inArray(lessons.chapterId, chs.map((c) => c.id)))
              .orderBy(asc(lessons.position), asc(lessons.createdAt));

      const prog =
        auth.role === "student" && ls.length > 0
          ? await tx
              .select()
              .from(lessonProgress)
              .where(and(eq(lessonProgress.userId, auth.userId), inArray(lessonProgress.lessonId, ls.map((l) => l.lesson.id))))
          : [];
      const byLesson = new Map(prog.map((p) => [p.lessonId, p]));

      return {
        batch,
        chapters: chs.map((c) => ({
          id: c.id,
          title: c.title,
          lessons: ls
            .filter((l) => l.lesson.chapterId === c.id)
            .map((l) => {
              const p = byLesson.get(l.lesson.id);
              return {
                id: l.lesson.id,
                title: l.lesson.title,
                description: l.lesson.description,
                kind: l.lesson.kind,
                url: l.lesson.url,
                durationSeconds: l.lesson.durationSeconds,
                file: l.lesson.fileId ? { id: l.lesson.fileId, name: l.fileName, size: l.fileSize, mime: l.fileMime } : null,
                progress: p ? { percent: p.percent, completed: p.completedAt !== null } : null,
              };
            }),
        })),
      };
    });
  });

  app.post("/batches/:id/chapters", { preHandler: staff }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = chapterBody.parse(req.body);
    const auth = req.auth!;
    const chapter = await inTenant(req, async (tx) => {
      await requireBatchAccess(tx, auth, id);
      const [m] = await tx
        .select({ n: sql<number>`coalesce(max(${chapters.position}), 0)::int` })
        .from(chapters)
        .where(eq(chapters.batchId, id));
      const [c] = await tx
        .insert(chapters)
        .values({ tenantId: auth.tenantId, batchId: id, title: body.title, position: (m?.n ?? 0) + 1 })
        .returning();
      await writeAudit(tx, auth.tenantId, { actorId: auth.userId, action: "chapter.create", entity: "chapter", entityId: c!.id });
      return c;
    });
    return reply.status(201).send(chapter);
  });

  app.delete("/chapters/:id", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      await chapterForStaff(tx, auth, id);
      await tx.delete(chapters).where(eq(chapters.id, id));
      await writeAudit(tx, auth.tenantId, { actorId: auth.userId, action: "chapter.delete", entity: "chapter", entityId: id });
      return { ok: true };
    });
  });

  app.post("/chapters/:id/lessons", { preHandler: staff }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = lessonBody.parse(req.body);
    const auth = req.auth!;
    const lesson = await inTenant(req, async (tx) => {
      await chapterForStaff(tx, auth, id);

      let fileId: string | null = null;
      if (body.kind !== "link") {
        const f = await requireOwnFile(tx, auth, body.fileId!);
        if (body.kind === "video" && !f.mime.startsWith("video/")) {
          throw badRequest("A video lesson needs a video file (mp4 or webm). Use the Document type for other files.");
        }
        fileId = f.id;
      }

      const [m] = await tx
        .select({ n: sql<number>`coalesce(max(${lessons.position}), 0)::int` })
        .from(lessons)
        .where(eq(lessons.chapterId, id));
      const [l] = await tx
        .insert(lessons)
        .values({
          tenantId: auth.tenantId,
          chapterId: id,
          title: body.title,
          description: body.description,
          kind: body.kind,
          fileId,
          url: body.kind === "link" ? body.url : null,
          durationSeconds: body.durationSeconds,
          position: (m?.n ?? 0) + 1,
          createdBy: auth.userId,
        })
        .returning();
      await writeAudit(tx, auth.tenantId, {
        actorId: auth.userId, action: "lesson.create", entity: "lesson", entityId: l!.id, payload: { kind: body.kind },
      });
      return l;
    });
    return reply.status(201).send(lesson);
  });

  app.delete("/lessons/:id", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const ctx = await lessonContext(tx, id);
      await requireBatchAccess(tx, auth, ctx.batchId);
      await tx.delete(lessons).where(eq(lessons.id, id));
      await writeAudit(tx, auth.tenantId, { actorId: auth.userId, action: "lesson.delete", entity: "lesson", entityId: id });
      return { ok: true };
    });
  });

  // ======================= One lesson, with a signed link to its file =======================
  app.get("/lessons/:id", { preHandler: authenticate }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const ctx = await lessonContext(tx, id);
      await requireBatchViewer(tx, auth, ctx.batchId);
      const [b] = await tx.select({ name: batches.name }).from(batches).where(eq(batches.id, ctx.batchId)).limit(1);

      let file: ReturnType<typeof fileView> | null = null;
      if (ctx.lesson.fileId) {
        const [f] = await tx.select().from(files).where(eq(files.id, ctx.lesson.fileId)).limit(1);
        if (f) file = fileView(f, auth.tenantId, ctx.lesson.kind === "video" ? VIDEO_TTL : FILE_TTL);
      }

      const [p] =
        auth.role === "student"
          ? await tx
              .select()
              .from(lessonProgress)
              .where(and(eq(lessonProgress.lessonId, id), eq(lessonProgress.userId, auth.userId)))
              .limit(1)
          : [];

      return {
        id: ctx.lesson.id,
        title: ctx.lesson.title,
        description: ctx.lesson.description,
        kind: ctx.lesson.kind,
        url: ctx.lesson.url,
        durationSeconds: ctx.lesson.durationSeconds,
        chapterTitle: ctx.chapterTitle,
        batchId: ctx.batchId,
        batchName: b?.name ?? "",
        file,
        progress: p ? { percent: p.percent, completed: p.completedAt !== null, positionSeconds: p.positionSeconds } : null,
      };
    });
  });

  // ======================= Watch progress =======================
  app.put("/lessons/:id/progress", { preHandler: student }, async (req) => {
    const { id } = idParams.parse(req.params);
    const input = progressBody.parse(req.body);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const ctx = await lessonContext(tx, id);
      await requireBatchViewer(tx, auth, ctx.batchId);

      const [prev] = await tx
        .select()
        .from(lessonProgress)
        .where(and(eq(lessonProgress.lessonId, id), eq(lessonProgress.userId, auth.userId)))
        .limit(1);
      const next = computeProgress(
        prev ? { percent: prev.percent, completed: prev.completedAt !== null, durationSeconds: prev.durationSeconds } : null,
        input,
      );

      await tx
        .insert(lessonProgress)
        .values({
          tenantId: auth.tenantId,
          lessonId: id,
          userId: auth.userId,
          positionSeconds: next.positionSeconds,
          durationSeconds: next.durationSeconds,
          percent: next.percent,
          completedAt: next.completed ? new Date() : null,
        })
        .onConflictDoUpdate({
          target: [lessonProgress.lessonId, lessonProgress.userId],
          set: {
            positionSeconds: next.positionSeconds,
            durationSeconds: next.durationSeconds,
            percent: next.percent,
            completedAt: next.completed ? sql`coalesce(${lessonProgress.completedAt}, now())` : null,
            updatedAt: new Date(),
          },
        });
      return { percent: next.percent, completed: next.completed, positionSeconds: next.positionSeconds };
    });
  });

  // Who has watched a lesson, for staff.
  app.get("/lessons/:id/progress", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const ctx = await lessonContext(tx, id);
      await requireBatchAccess(tx, auth, ctx.batchId);
      return tx
        .select({
          studentId: students.id,
          name: users.name,
          rollNo: students.rollNo,
          percent: sql<number>`coalesce(${lessonProgress.percent}, 0)::float8`,
          completed: sql<boolean>`${lessonProgress.completedAt} is not null`,
          updatedAt: lessonProgress.updatedAt,
        })
        .from(enrollments)
        .innerJoin(students, eq(students.id, enrollments.studentId))
        .innerJoin(users, eq(users.id, students.userId))
        .leftJoin(lessonProgress, and(eq(lessonProgress.userId, students.userId), eq(lessonProgress.lessonId, id)))
        .where(eq(enrollments.batchId, ctx.batchId))
        .orderBy(asc(students.rollNo));
    });
  });
}
