import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  courses, emailOutbox, leadNotes, leads, students, tenants, users, withTenant,
  eq, and, or, ilike, inArray, asc, desc, gte, sql, type Tx,
} from "@shiksha/db";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { writeAudit } from "../../core/audit";
import { badRequest, notFound } from "../../core/errors";
import { conflict, idParams, likeTerm, pageQuery, rethrowUnique } from "../../core/http";
import { generateTempPassword, hashPassword } from "../../core/passwords";
import { env } from "../../env";
import { enrollStudent } from "../academics/enroll";
import { dateInZone } from "../live/calc";
import {
  LEAD_STATUSES, OPEN_STATUSES, admissionNumber, conversionRate, meritRanks, normalizePhone, statusChangeProblem,
  type LeadStatus,
} from "./rules";

const admin = requireRole("admin");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const enquiryBody = z.object({
  institute: z.string().trim().toLowerCase().min(2).max(64),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(5).max(30),
  email: z.string().trim().email().max(200).toLowerCase().optional(),
  guardianName: z.string().trim().max(120).optional(),
  courseId: z.string().uuid().optional(),
  message: z.string().trim().max(1000).optional(),
  website: z.string().max(200).optional(), // hidden trap field: people leave it empty, bots fill it in
});

const manualBody = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(5).max(30),
  email: z.string().trim().email().max(200).toLowerCase().optional(),
  guardianName: z.string().trim().max(120).optional(),
  courseId: z.string().uuid().optional(),
  message: z.string().trim().max(1000).optional(),
  source: z.enum(["walk-in", "phone", "referral", "other"]).default("walk-in"),
});

const patchBody = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(200).toLowerCase().nullable().optional(),
  guardianName: z.string().trim().max(120).nullable().optional(),
  courseId: z.string().uuid().nullable().optional(),
  nextFollowUpOn: dateStr.nullable().optional(),
  entranceScore: z.number().min(0).max(10000).nullable().optional(),
});

const listQuery = pageQuery.extend({ status: z.enum(LEAD_STATUSES).optional() });
const meritQuery = z.object({ courseId: z.string().uuid().optional() });
const convertBody = z.object({ batchId: z.string().uuid() });
const noteBody = z.object({ body: z.string().trim().min(1).max(2000) });

async function requireCourse(tx: Tx, courseId: string) {
  const [c] = await tx.select({ id: courses.id }).from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!c) throw notFound("Course not found");
}

export async function admissionRoutes(app: FastifyInstance) {
  // ======================= Public: no sign-in =======================
  app.get("/public/institutes/:slug", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req) => {
    const { slug } = z.object({ slug: z.string().trim().toLowerCase().min(2).max(64) }).parse(req.params);
    const [t] = await app.db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
    if (!t) throw notFound("Institute not found");
    const list = await withTenant(app.db, t.id, (tx) =>
      tx.select({ id: courses.id, name: courses.name }).from(courses).orderBy(asc(courses.name)),
    );
    return { name: t.name, courses: list };
  });

  app.post("/public/enquiries", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req, reply) => {
    const b = enquiryBody.parse(req.body);
    // Bots get the same answer as people, so they can't tell they were dropped.
    if (b.website) return reply.status(201).send({ ok: true });

    const phone = normalizePhone(b.phone);
    if (!phone) throw badRequest("Enter a valid phone number.");
    const [t] = await app.db.select().from(tenants).where(eq(tenants.slug, b.institute)).limit(1);
    if (!t) throw notFound("Institute not found");

    await withTenant(app.db, t.id, async (tx) => {
      // The same phone number asking twice in a day is one enquiry, not two.
      const since = new Date(Date.now() - 24 * 3600_000);
      const [dup] = await tx
        .select({ id: leads.id })
        .from(leads)
        .where(and(eq(leads.phone, phone), gte(leads.createdAt, since)))
        .limit(1);
      if (dup) return;

      if (b.courseId) await requireCourse(tx, b.courseId);
      await tx.insert(leads).values({
        tenantId: t.id,
        name: b.name,
        phone,
        email: b.email,
        guardianName: b.guardianName,
        courseId: b.courseId,
        message: b.message,
        source: "website",
      });
      if (b.email) {
        const org = oneLine(t.name);
        await tx.insert(emailOutbox).values({
          tenantId: t.id,
          toEmail: b.email,
          subject: `[${org}] We received your enquiry`,
          bodyText: [
            `Hi ${oneLine(b.name)},`,
            "",
            `Thank you for your interest in ${org}. We've received your enquiry and our admissions team will contact you on ${phone} soon.`,
            "",
            org,
          ].join("\n"),
        });
      }
    });
    return reply.status(201).send({ ok: true });
  });

  // ======================= Staff: enquiries =======================
  app.post("/leads", { preHandler: admin }, async (req, reply) => {
    const b = manualBody.parse(req.body);
    const phone = normalizePhone(b.phone);
    if (!phone) throw badRequest("Enter a valid phone number.");
    const { tenantId, userId } = req.auth!;
    const id = await inTenant(req, async (tx) => {
      if (b.courseId) await requireCourse(tx, b.courseId);
      const [l] = await tx
        .insert(leads)
        .values({
          tenantId, name: b.name, phone, email: b.email, guardianName: b.guardianName,
          courseId: b.courseId, message: b.message, source: b.source, createdBy: userId,
        })
        .returning({ id: leads.id });
      await writeAudit(tx, tenantId, { actorId: userId, action: "lead.create", entity: "lead", entityId: l!.id, payload: { source: b.source } });
      return l!.id;
    });
    return reply.status(201).send({ id });
  });

  app.get("/leads", { preHandler: admin }, async (req) => {
    const { page, pageSize, q, status } = listQuery.parse(req.query);
    return inTenant(req, async (tx) => {
      const today = dateInZone(new Date(), env.APP_TIMEZONE);
      const where = and(
        status ? eq(leads.status, status) : undefined,
        q
          ? or(ilike(leads.name, likeTerm(q)), ilike(leads.phone, likeTerm(q)), ilike(leads.email, likeTerm(q)), ilike(leads.admissionNo, likeTerm(q)))
          : undefined,
      );
      const items = await tx
        .select({
          id: leads.id, name: leads.name, phone: leads.phone, email: leads.email, status: leads.status, source: leads.source,
          courseName: courses.name, entranceScore: leads.entranceScore, nextFollowUpOn: leads.nextFollowUpOn,
          admissionNo: leads.admissionNo, createdAt: leads.createdAt,
        })
        .from(leads)
        .leftJoin(courses, eq(courses.id, leads.courseId))
        .where(where)
        .orderBy(desc(leads.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const [t] = await tx.select({ total: sql<number>`count(*)::int` }).from(leads).where(where);
      return {
        items: items.map((i) => ({
          ...i,
          followUpDue: !!i.nextFollowUpOn && i.nextFollowUpOn <= today && OPEN_STATUSES.includes(i.status),
        })),
        total: t?.total ?? 0,
        page,
        pageSize,
      };
    });
  });

  app.get("/leads/funnel", { preHandler: admin }, async (req) =>
    inTenant(req, async (tx) => {
      const today = dateInZone(new Date(), env.APP_TIMEZONE);
      const byStatusRows = await tx.select({ status: leads.status, n: sql<number>`count(*)::int` }).from(leads).groupBy(leads.status);
      const bySource = await tx
        .select({ source: leads.source, count: sql<number>`count(*)::int` })
        .from(leads)
        .groupBy(leads.source)
        .orderBy(desc(sql`count(*)`));
      const [due] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(leads)
        .where(and(inArray(leads.status, OPEN_STATUSES), sql`${leads.nextFollowUpOn} <= ${today}`));

      const byStatus = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0])) as Record<LeadStatus, number>;
      for (const r of byStatusRows) byStatus[r.status] = r.n;
      const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
      return { total, byStatus, bySource, followUpsDue: due?.n ?? 0, conversion: conversionRate(byStatus.admitted, total) };
    }),
  );

  app.get("/leads/merit", { preHandler: admin }, async (req) => {
    const { courseId } = meritQuery.parse(req.query);
    return inTenant(req, async (tx) => {
      const rows = await tx
        .select({
          id: leads.id, name: leads.name, phone: leads.phone, status: leads.status,
          score: leads.entranceScore, courseName: courses.name,
        })
        .from(leads)
        .leftJoin(courses, eq(courses.id, leads.courseId))
        .where(
          and(
            sql`${leads.entranceScore} is not null`,
            inArray(leads.status, OPEN_STATUSES),
            courseId ? eq(leads.courseId, courseId) : undefined,
          ),
        )
        .limit(500);
      return meritRanks(rows.map((r) => ({ ...r, score: r.score as number })));
    });
  });

  app.get("/leads/:id", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    return inTenant(req, async (tx) => {
      const [row] = await tx
        .select({ lead: leads, courseName: courses.name })
        .from(leads)
        .leftJoin(courses, eq(courses.id, leads.courseId))
        .where(eq(leads.id, id))
        .limit(1);
      if (!row) throw notFound("Enquiry not found");
      const notes = await tx
        .select({ id: leadNotes.id, body: leadNotes.body, authorName: users.name, createdAt: leadNotes.createdAt })
        .from(leadNotes)
        .leftJoin(users, eq(users.id, leadNotes.authorId))
        .where(eq(leadNotes.leadId, id))
        .orderBy(desc(leadNotes.createdAt));
      return { ...row.lead, courseName: row.courseName, notes };
    });
  });

  app.patch("/leads/:id", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    const body = patchBody.parse(req.body);
    if (Object.keys(body).length === 0) throw badRequest("Nothing to update");
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const [l] = await tx.select().from(leads).where(eq(leads.id, id)).for("update");
      if (!l) throw notFound("Enquiry not found");
      if (l.status === "admitted") throw conflict("This enquiry has been admitted, so it can't be edited. You can still add notes.");
      if (body.status) {
        const problem = statusChangeProblem(l.status, body.status);
        if (problem) throw conflict(problem);
      }
      if (body.courseId) await requireCourse(tx, body.courseId);
      await tx.update(leads).set({ ...body, updatedAt: new Date() }).where(eq(leads.id, id));
      await writeAudit(tx, tenantId, {
        actorId: userId, action: "lead.update", entity: "lead", entityId: id, payload: { fields: Object.keys(body) },
      });
      return { ok: true };
    });
  });

  app.post("/leads/:id/notes", { preHandler: admin }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const { body } = noteBody.parse(req.body);
    const { tenantId, userId } = req.auth!;
    await inTenant(req, async (tx) => {
      const [l] = await tx.select({ id: leads.id }).from(leads).where(eq(leads.id, id)).limit(1);
      if (!l) throw notFound("Enquiry not found");
      await tx.insert(leadNotes).values({ tenantId, leadId: id, authorId: userId, body });
      await tx.update(leads).set({ updatedAt: new Date() }).where(eq(leads.id, id));
    });
    return reply.status(201).send({ ok: true });
  });

  // ======================= Admit: the enquiry becomes a student =======================
  app.post("/leads/:id/convert", { preHandler: admin }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const { batchId } = convertBody.parse(req.body);
    const { tenantId, userId } = req.auth!;

    // Hashing is slow, so it happens before the transaction opens.
    const temporaryPassword = generateTempPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    try {
      const out = await inTenant(req, async (tx) => {
        const [l] = await tx.select().from(leads).where(eq(leads.id, id)).for("update");
        if (!l) throw notFound("Enquiry not found");
        if (l.status === "admitted") throw conflict("This enquiry has already been admitted.");
        if (!l.email) throw badRequest("Add an email address to this enquiry first. It becomes the student's sign-in.");

        // One counter per institute per year; the lock keeps two admissions from taking the same number.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"admission:" + tenantId}))`);
        const year = dateInZone(new Date(), env.APP_TIMEZONE).slice(0, 4);
        const [c] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(leads)
          .where(sql`${leads.admissionNo} like ${`ADM-${year}-%`}`);
        const admissionNo = admissionNumber(year, (c?.n ?? 0) + 1);

        const [u] = await tx
          .insert(users)
          .values({ tenantId, email: l.email, passwordHash, name: l.name, role: "student" })
          .returning({ id: users.id });
        const [s] = await tx
          .insert(students)
          .values({ tenantId, userId: u!.id, rollNo: admissionNo, guardianName: l.guardianName, guardianPhone: l.phone })
          .returning({ id: students.id });

        await enrollStudent(tx, tenantId, batchId, s!.id);

        await tx.update(leads).set({ status: "admitted", studentId: s!.id, admissionNo, updatedAt: new Date() }).where(eq(leads.id, id));
        await tx.insert(leadNotes).values({ tenantId, leadId: id, authorId: userId, body: `Admitted as ${admissionNo}.` });
        await writeAudit(tx, tenantId, {
          actorId: userId, action: "lead.admit", entity: "lead", entityId: id, payload: { admissionNo, batchId },
        });
        return { studentId: s!.id, admissionNo };
      });
      return reply.status(201).send({ ...out, rollNo: out.admissionNo, temporaryPassword });
    } catch (e) {
      rethrowUnique(e, "That email or admission number is already in use. Change the enquiry's email and try again.");
    }
  });
}
