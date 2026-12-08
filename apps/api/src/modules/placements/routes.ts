import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  batches, placementApplications, placementDriveBatches, placementDrives, students, users,
  eq, and, asc, desc, inArray, sql, type Tx,
} from "@shiksha/db";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { writeAudit } from "../../core/audit";
import { AppError, notFound } from "../../core/errors";
import { conflict, idParams, rethrowUnique } from "../../core/http";
import { studentIdOf } from "../../core/people";
import { studentProfile } from "./profile";
import { canMove, checkEligibility, driveOpen, type Criteria } from "./rules";

const admin = requireRole("admin");
const student = requireRole("student");

const driveBody = z.object({
  companyName: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(5000).optional(),
  packageText: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  deadlineAt: z.string().datetime({ offset: true }),
  minPercentage: z.number().min(0).max(100).optional(),
  minAttendance: z.number().min(0).max(100).optional(),
  batchIds: z.array(z.string().uuid()).max(50).default([]),
});
const addBody = z.object({ studentId: z.string().uuid(), override: z.boolean().default(false) });
const statusBody = z.object({
  status: z.enum(["applied", "shortlisted", "offered", "placed", "rejected"]),
  note: z.string().trim().max(500).optional(),
});

type Drive = typeof placementDrives.$inferSelect;

async function loadDrive(tx: Tx, id: string) {
  const [d] = await tx.select().from(placementDrives).where(eq(placementDrives.id, id)).limit(1);
  if (!d) throw notFound("Drive not found");
  const bs = await tx
    .select({ id: placementDriveBatches.batchId })
    .from(placementDriveBatches)
    .where(eq(placementDriveBatches.driveId, id));
  return { d, batchIds: bs.map((b) => b.id) };
}

const criteriaOf = (d: Drive, batchIds: string[]): Criteria => ({
  minPercentage: d.minPercentage,
  minAttendance: d.minAttendance,
  batchIds,
});
const isOpen = (d: Drive) => driveOpen({ closedAt: d.closedAt, deadlineMs: d.deadlineAt.getTime(), nowMs: Date.now() });

export async function placementRoutes(app: FastifyInstance) {
  // ======================= Admin: drives =======================
  app.post("/drives", { preHandler: admin }, async (req, reply) => {
    const body = driveBody.parse(req.body);
    const { tenantId, userId } = req.auth!;
    const id = await inTenant(req, async (tx) => {
      const batchIds = [...new Set(body.batchIds)];
      if (batchIds.length > 0) {
        const found = await tx.select({ id: batches.id }).from(batches).where(inArray(batches.id, batchIds));
        if (found.length !== batchIds.length) throw notFound("One or more batches were not found");
      }
      const [d] = await tx
        .insert(placementDrives)
        .values({
          tenantId,
          companyName: body.companyName,
          title: body.title,
          description: body.description,
          packageText: body.packageText,
          location: body.location,
          deadlineAt: new Date(body.deadlineAt),
          minPercentage: body.minPercentage,
          minAttendance: body.minAttendance,
          createdBy: userId,
        })
        .returning();
      if (batchIds.length > 0) {
        await tx.insert(placementDriveBatches).values(batchIds.map((batchId) => ({ tenantId, driveId: d!.id, batchId })));
      }
      await writeAudit(tx, tenantId, {
        actorId: userId, action: "drive.create", entity: "drive", entityId: d!.id, payload: { company: body.companyName },
      });
      return d!.id;
    });
    return reply.status(201).send({ id });
  });

  app.get("/drives", { preHandler: admin }, async (req) =>
    inTenant(req, async (tx) => {
      const rows = await tx
        .select({
          id: placementDrives.id,
          companyName: placementDrives.companyName,
          title: placementDrives.title,
          packageText: placementDrives.packageText,
          deadlineAt: placementDrives.deadlineAt,
          closedAt: placementDrives.closedAt,
          minPercentage: placementDrives.minPercentage,
          minAttendance: placementDrives.minAttendance,
          applicants: sql<number>`(select count(*)::int from placement_applications a where a.drive_id = "placement_drives"."id")`,
          placed: sql<number>`(select count(*)::int from placement_applications a where a.drive_id = "placement_drives"."id" and a.status = 'placed')`,
        })
        .from(placementDrives)
        .orderBy(desc(placementDrives.deadlineAt))
        .limit(100);
      const now = Date.now();
      return rows.map((r) => ({
        ...r,
        open: driveOpen({ closedAt: r.closedAt, deadlineMs: r.deadlineAt.getTime(), nowMs: now }),
      }));
    }),
  );

  app.get("/drives/:id", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    return inTenant(req, async (tx) => {
      const { d, batchIds } = await loadDrive(tx, id);
      const bs = batchIds.length
        ? await tx.select({ id: batches.id, name: batches.name }).from(batches).where(inArray(batches.id, batchIds)).orderBy(asc(batches.name))
        : [];
      const applicants = await tx
        .select({
          id: placementApplications.id,
          studentId: students.id,
          name: users.name,
          rollNo: students.rollNo,
          status: placementApplications.status,
          percentage: placementApplications.percentageAtApply,
          attendance: placementApplications.attendanceAtApply,
          overridden: placementApplications.overridden,
          note: placementApplications.note,
          appliedAt: placementApplications.appliedAt,
        })
        .from(placementApplications)
        .innerJoin(students, eq(students.id, placementApplications.studentId))
        .innerJoin(users, eq(users.id, students.userId))
        .where(eq(placementApplications.driveId, id))
        .orderBy(asc(placementApplications.appliedAt));
      return { ...d, open: isOpen(d), batches: bs, applicants };
    });
  });

  const setClosed = (closed: boolean) => async (req: Parameters<typeof inTenant>[0]) => {
    const { id } = idParams.parse(req.params);
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const { d } = await loadDrive(tx, id);
      if (closed && d.closedAt) throw conflict("This drive is already closed.");
      if (!closed && !d.closedAt) throw conflict("This drive isn't closed.");
      await tx.update(placementDrives).set({ closedAt: closed ? new Date() : null }).where(eq(placementDrives.id, id));
      await writeAudit(tx, tenantId, { actorId: userId, action: closed ? "drive.close" : "drive.reopen", entity: "drive", entityId: id });
      return { ok: true };
    });
  };
  app.post("/drives/:id/close", { preHandler: admin }, setClosed(true));
  app.post("/drives/:id/reopen", { preHandler: admin }, setClosed(false));

  app.delete("/drives/:id", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      await loadDrive(tx, id);
      const [n] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(placementApplications)
        .where(eq(placementApplications.driveId, id));
      if ((n?.n ?? 0) > 0) throw conflict("This drive has applicants, so it can't be deleted. Close it instead.");
      await tx.delete(placementDrives).where(eq(placementDrives.id, id));
      await writeAudit(tx, tenantId, { actorId: userId, action: "drive.delete", entity: "drive", entityId: id });
      return { ok: true };
    });
  });

  // ======================= Admin: applicants =======================
  // Adds a student by hand. Ineligible students need override: true, and are marked as such.
  app.post("/drives/:id/applications", { preHandler: admin }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = addBody.parse(req.body);
    const { tenantId, userId } = req.auth!;
    try {
      const out = await inTenant(req, async (tx) => {
        const { d, batchIds } = await loadDrive(tx, id);
        const [stu] = await tx.select({ id: students.id }).from(students).where(eq(students.id, body.studentId)).limit(1);
        if (!stu) throw notFound("Student not found");

        const profile = await studentProfile(tx, tenantId, stu.id);
        const elig = checkEligibility(criteriaOf(d, batchIds), profile);
        if (!elig.eligible && !body.override) throw new AppError(409, "not_eligible", elig.reasons.join(" "));

        const overridden = !elig.eligible;
        const [a] = await tx
          .insert(placementApplications)
          .values({
            tenantId,
            driveId: id,
            studentId: stu.id,
            percentageAtApply: profile.percentage,
            attendanceAtApply: profile.attendance,
            overridden,
            overriddenBy: overridden ? userId : null,
          })
          .returning({ id: placementApplications.id });
        await writeAudit(tx, tenantId, {
          actorId: userId, action: "application.add", entity: "drive", entityId: id, payload: { studentId: stu.id, overridden },
        });
        return { id: a!.id, overridden };
      });
      return reply.status(201).send(out);
    } catch (e) {
      rethrowUnique(e, "This student has already applied.");
    }
  });

  app.patch("/applications/:id", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    const body = statusBody.parse(req.body);
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const [a] = await tx.select().from(placementApplications).where(eq(placementApplications.id, id)).for("update");
      if (!a) throw notFound("Application not found");
      if (!canMove(a.status, body.status)) throw conflict(`An application that is ${a.status} can't move to ${body.status}.`);
      await tx
        .update(placementApplications)
        .set({ status: body.status, note: body.note ?? a.note, updatedAt: new Date() })
        .where(eq(placementApplications.id, id));
      await writeAudit(tx, tenantId, {
        actorId: userId, action: "application.status", entity: "application", entityId: id, payload: { from: a.status, to: body.status },
      });
      return { ok: true, status: body.status };
    });
  });

  // ======================= Student =======================
  app.get("/me/drives", { preHandler: student }, async (req) => {
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const sid = await studentIdOf(tx, userId);
      const profile = await studentProfile(tx, tenantId, sid);

      const rows = await tx
        .select({
          drive: placementDrives,
          appStatus: placementApplications.status,
        })
        .from(placementDrives)
        .leftJoin(
          placementApplications,
          and(eq(placementApplications.driveId, placementDrives.id), eq(placementApplications.studentId, sid)),
        )
        .orderBy(desc(placementDrives.deadlineAt))
        .limit(100);

      const ids = rows.map((r) => r.drive.id);
      const links = ids.length
        ? await tx
            .select({ driveId: placementDriveBatches.driveId, batchId: placementDriveBatches.batchId })
            .from(placementDriveBatches)
            .where(inArray(placementDriveBatches.driveId, ids))
        : [];
      const batchesOf = (driveId: string) => links.filter((l) => l.driveId === driveId).map((l) => l.batchId);

      return rows.flatMap((r) => {
        const batchIds = batchesOf(r.drive.id);
        const mine = r.appStatus !== null;
        const visible = batchIds.length === 0 || profile.batchIds.some((b) => batchIds.includes(b));
        if (!visible && !mine) return [];
        const elig = checkEligibility(criteriaOf(r.drive, batchIds), profile);
        return [
          {
            id: r.drive.id,
            companyName: r.drive.companyName,
            title: r.drive.title,
            description: r.drive.description,
            packageText: r.drive.packageText,
            location: r.drive.location,
            deadlineAt: r.drive.deadlineAt,
            open: isOpen(r.drive),
            minPercentage: r.drive.minPercentage,
            minAttendance: r.drive.minAttendance,
            eligible: elig.eligible,
            reasons: elig.reasons,
            application: r.appStatus ? { status: r.appStatus } : null,
          },
        ];
      });
    });
  });

  app.post("/me/drives/:id/apply", { preHandler: student }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const { tenantId, userId } = req.auth!;
    try {
      await inTenant(req, async (tx) => {
        const sid = await studentIdOf(tx, userId);
        const { d, batchIds } = await loadDrive(tx, id);
        const profile = await studentProfile(tx, tenantId, sid);
        if (batchIds.length > 0 && !profile.batchIds.some((b) => batchIds.includes(b))) throw notFound("Drive not found");
        if (!isOpen(d)) throw conflict("Applications for this drive are closed.");

        const elig = checkEligibility(criteriaOf(d, batchIds), profile);
        if (!elig.eligible) throw new AppError(409, "not_eligible", elig.reasons.join(" "));

        await tx.insert(placementApplications).values({
          tenantId,
          driveId: id,
          studentId: sid,
          percentageAtApply: profile.percentage,
          attendanceAtApply: profile.attendance,
        });
        await writeAudit(tx, tenantId, { actorId: userId, action: "application.apply", entity: "drive", entityId: id });
      });
      return reply.status(201).send({ ok: true });
    } catch (e) {
      rethrowUnique(e, "You have already applied to this drive.");
    }
  });

  app.delete("/me/drives/:id/apply", { preHandler: student }, async (req) => {
    const { id } = idParams.parse(req.params);
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const sid = await studentIdOf(tx, userId);
      const [a] = await tx
        .select()
        .from(placementApplications)
        .where(and(eq(placementApplications.driveId, id), eq(placementApplications.studentId, sid)))
        .for("update");
      if (!a) throw notFound("You haven't applied to this drive.");
      if (a.status !== "applied") throw conflict("Your application has moved on, so it can't be withdrawn here. Ask the placement cell.");
      await tx.delete(placementApplications).where(eq(placementApplications.id, a.id));
      await writeAudit(tx, tenantId, { actorId: userId, action: "application.withdraw", entity: "drive", entityId: id });
      return { ok: true };
    });
  });
}
