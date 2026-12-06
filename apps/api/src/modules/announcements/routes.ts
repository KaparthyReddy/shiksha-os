import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  announcementReads, announcements, batches, emailOutbox, enrollments, students, tenants, users,
  eq, and, or, desc, inArray, isNull, sql, type Tx,
} from "@shiksha/db";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { writeAudit } from "../../core/audit";
import { badRequest, forbidden, notFound } from "../../core/errors";
import { idParams } from "../../core/http";
import { studentIdOf } from "../../core/people";
import { requireBatchAccess, teacherBatchScope } from "../../core/batch-access";
import { env } from "../../env";

const staff = requireRole("admin", "teacher");
const student = requireRole("student");
const MAX_EMAIL = 2000;

const createBody = z.object({
  batchId: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(1).max(5000),
  sendEmail: z.boolean().default(false),
});

/** Announcements a student can see: those for everyone, and those for batches they're in. */
function visibleToStudent(tx: Tx, studentId: string) {
  return or(
    isNull(announcements.batchId),
    inArray(
      announcements.batchId,
      tx.select({ id: enrollments.batchId }).from(enrollments).where(eq(enrollments.studentId, studentId)),
    ),
  );
}

const readBy = (userId: string) =>
  sql<boolean>`exists(select 1 from ${announcementReads} r where r.announcement_id = ${announcements.id} and r.user_id = ${userId})`;

const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ");

export async function announcementRoutes(app: FastifyInstance) {
  // ======================= Post =======================
  app.post("/announcements", { preHandler: staff }, async (req, reply) => {
    const body = createBody.parse(req.body);
    const auth = req.auth!;
    if (!body.batchId && auth.role !== "admin") {
      throw forbidden("Only admins can post to everyone. Choose one of your batches.");
    }

    const result = await inTenant(req, async (tx) => {
      if (body.batchId) await requireBatchAccess(tx, auth, body.batchId);

      let recipients: string[] = [];
      if (body.sendEmail) {
        const rows = await tx
          .select({ email: users.email })
          .from(students)
          .innerJoin(users, eq(users.id, students.userId))
          .where(
            and(
              eq(users.isActive, true),
              body.batchId
                ? inArray(
                    students.id,
                    tx.select({ id: enrollments.studentId }).from(enrollments).where(eq(enrollments.batchId, body.batchId)),
                  )
                : undefined,
            ),
          )
          .limit(MAX_EMAIL + 1);
        if (rows.length > MAX_EMAIL) {
          throw badRequest(`That's more than ${MAX_EMAIL} recipients. Post without email, or choose a single batch.`);
        }
        recipients = rows.map((r) => r.email);
      }

      const [a] = await tx
        .insert(announcements)
        .values({
          tenantId: auth.tenantId,
          batchId: body.batchId,
          title: body.title,
          body: body.body,
          emailedCount: recipients.length,
          createdBy: auth.userId,
        })
        .returning();

      if (recipients.length > 0) {
        const [org] = await tx.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, auth.tenantId)).limit(1);
        const [author] = await tx.select({ name: users.name }).from(users).where(eq(users.id, auth.userId)).limit(1);
        const subject = oneLine(`[${org?.name ?? "Announcement"}] ${body.title}`);
        const text = `${body.body}\n\n— ${author?.name ?? "Staff"}, ${org?.name ?? ""}\n\nSee all announcements: ${env.WEB_URL}/student/announcements`;
        for (let i = 0; i < recipients.length; i += 500) {
          await tx.insert(emailOutbox).values(
            recipients.slice(i, i + 500).map((toEmail) => ({ tenantId: auth.tenantId, toEmail, subject, bodyText: text })),
          );
        }
      }

      await writeAudit(tx, auth.tenantId, {
        actorId: auth.userId,
        action: "announcement.create",
        entity: "announcement",
        entityId: a!.id,
        payload: { batchId: body.batchId ?? null, emailed: recipients.length },
      });
      return { id: a!.id, emailed: recipients.length };
    });
    return reply.status(201).send(result);
  });

  // ======================= Staff list =======================
  app.get("/announcements", { preHandler: staff }, async (req) => {
    const auth = req.auth!;
    return inTenant(req, (tx) =>
      tx
        .select({
          id: announcements.id,
          title: announcements.title,
          body: announcements.body,
          batchId: announcements.batchId,
          batchName: batches.name,
          authorName: users.name,
          emailedCount: announcements.emailedCount,
          createdAt: announcements.createdAt,
          readCount: sql<number>`(select count(*)::int from ${announcementReads} r where r.announcement_id = ${announcements.id})`,
          audienceSize: sql<number>`case when ${announcements.batchId} is null then (select count(*)::int from ${students} s) else (select count(*)::int from ${enrollments} e where e.batch_id = ${announcements.batchId}) end`,
        })
        .from(announcements)
        .leftJoin(batches, eq(batches.id, announcements.batchId))
        .leftJoin(users, eq(users.id, announcements.createdBy))
        .where(
          auth.role === "teacher"
            ? or(
                isNull(announcements.batchId),
                inArray(announcements.batchId, tx.select({ id: batches.id }).from(batches).where(teacherBatchScope(tx, auth))),
              )
            : undefined,
        )
        .orderBy(desc(announcements.createdAt))
        .limit(50),
    );
  });

  app.delete("/announcements/:id", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const [a] = await tx.select().from(announcements).where(eq(announcements.id, id)).limit(1);
      // Teachers can only remove their own posts; anything else looks like it doesn't exist.
      if (!a || (auth.role === "teacher" && a.createdBy !== auth.userId)) throw notFound("Announcement not found");
      await tx.delete(announcements).where(eq(announcements.id, id));
      await writeAudit(tx, auth.tenantId, { actorId: auth.userId, action: "announcement.delete", entity: "announcement", entityId: id });
      return { ok: true };
    });
  });

  // ======================= Student feed =======================
  app.get("/me/announcements", { preHandler: student }, async (req) => {
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const sid = await studentIdOf(tx, auth.userId);
      const visible = visibleToStudent(tx, sid);

      const items = await tx
        .select({
          id: announcements.id,
          title: announcements.title,
          body: announcements.body,
          batchName: batches.name,
          authorName: users.name,
          createdAt: announcements.createdAt,
          read: readBy(auth.userId),
        })
        .from(announcements)
        .leftJoin(batches, eq(batches.id, announcements.batchId))
        .leftJoin(users, eq(users.id, announcements.createdBy))
        .where(visible)
        .orderBy(desc(announcements.createdAt))
        .limit(50);

      const [u] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(announcements)
        .where(and(visible, sql`not exists(select 1 from ${announcementReads} r where r.announcement_id = ${announcements.id} and r.user_id = ${auth.userId})`));

      return { unread: u?.n ?? 0, items };
    });
  });

  app.post("/me/announcements/:id/read", { preHandler: student }, async (req) => {
    const { id } = idParams.parse(req.params);
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const sid = await studentIdOf(tx, auth.userId);
      const [a] = await tx.select({ id: announcements.id }).from(announcements).where(and(eq(announcements.id, id), visibleToStudent(tx, sid))).limit(1);
      if (!a) throw notFound("Announcement not found");
      await tx
        .insert(announcementReads)
        .values({ tenantId: auth.tenantId, announcementId: id, userId: auth.userId })
        .onConflictDoNothing();
      return { ok: true };
    });
  });

  app.post("/me/announcements/read-all", { preHandler: student }, async (req) => {
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const sid = await studentIdOf(tx, auth.userId);
      const visible = await tx.select({ id: announcements.id }).from(announcements).where(visibleToStudent(tx, sid)).limit(500);
      if (visible.length > 0) {
        await tx
          .insert(announcementReads)
          .values(visible.map((v) => ({ tenantId: auth.tenantId, announcementId: v.id, userId: auth.userId })))
          .onConflictDoNothing();
      }
      return { ok: true, marked: visible.length };
    });
  });
}
