import { formatPaise } from "@shiksha/pdf";
import {
  batches, emailOutbox, enrollments, invoices, liveClasses, payments, students, tenants, users, withTenant,
  eq, and, or, inArray, isNull, sql, type Db,
} from "@shiksha/db";
import { env } from "../env";
import { log } from "../log";
import {
  CLASS_REMIND_MINUTES, REMIND_EVERY_DAYS, REMIND_WITHIN_DAYS,
  addDays, classEmail, dateInZone, feeEmail, formatWhen,
} from "./reminders-calc";

const DAY = 86_400_000;

export async function queueFeeReminders(db: Db, now = new Date()): Promise<void> {
  const all = await db.select({ id: tenants.id, name: tenants.name }).from(tenants);
  let queued = 0;

  for (const t of all) {
    try {
      queued += await withTenant(db, t.id, async (tx) => {
        const today = dateInZone(now, env.APP_TIMEZONE);
        const cutoff = new Date(now.getTime() - REMIND_EVERY_DAYS * DAY).toISOString();

        const rows = await tx
          .select({
            id: invoices.id,
            amountPaise: invoices.amountPaise,
            dueOn: invoices.dueOn,
            studentName: users.name,
            email: users.email,
            paidPaise: sql<number>`coalesce((select sum(p.amount_paise) from ${payments} p where p.invoice_id = ${invoices.id}), 0)::float8`,
          })
          .from(invoices)
          .innerJoin(students, eq(students.id, invoices.studentId))
          .innerJoin(users, eq(users.id, students.userId))
          .where(
            and(
              inArray(invoices.status, ["pending", "partial"]),
              sql`${invoices.dueOn} is not null`,
              sql`${invoices.dueOn} <= ${addDays(today, REMIND_WITHIN_DAYS)}`,
              eq(users.isActive, true),
              or(isNull(invoices.lastRemindedAt), sql`${invoices.lastRemindedAt} < ${cutoff}::timestamptz`),
            ),
          )
          .limit(100);

        const due = rows.filter((r) => r.dueOn !== null && r.amountPaise - r.paidPaise > 0);
        if (due.length === 0) return 0;

        await tx.insert(emailOutbox).values(
          due.map((r) => {
            const m = feeEmail({
              orgName: t.name,
              studentName: r.studentName,
              amount: formatPaise(r.amountPaise - r.paidPaise),
              dueOn: r.dueOn!,
              today,
            });
            return { tenantId: t.id, toEmail: r.email, subject: m.subject, bodyText: m.text };
          }),
        );
        await tx.update(invoices).set({ lastRemindedAt: now }).where(inArray(invoices.id, due.map((r) => r.id)));
        return due.length;
      });
    } catch (e) {
      log.error(`fee reminders failed for ${t.name}`, e);
    }
  }
  if (queued > 0) log.info(`fee reminders: queued ${queued}`);
}

export async function queueClassReminders(db: Db, now = new Date()): Promise<void> {
  const all = await db.select({ id: tenants.id, name: tenants.name }).from(tenants);
  let queued = 0;

  for (const t of all) {
    try {
      queued += await withTenant(db, t.id, async (tx) => {
        const classes = await tx
          .select({
            id: liveClasses.id,
            title: liveClasses.title,
            scheduledAt: liveClasses.scheduledAt,
            batchId: liveClasses.batchId,
            batchName: batches.name,
          })
          .from(liveClasses)
          .innerJoin(batches, eq(batches.id, liveClasses.batchId))
          .where(
            and(
              eq(liveClasses.status, "scheduled"),
              isNull(liveClasses.reminderSentAt),
              sql`${liveClasses.scheduledAt} > ${now.toISOString()}::timestamptz`,
              sql`${liveClasses.scheduledAt} <= ${new Date(now.getTime() + CLASS_REMIND_MINUTES * 60_000).toISOString()}::timestamptz`,
            ),
          )
          .limit(50);

        let count = 0;
        for (const c of classes) {
          const people = await tx
            .select({ name: users.name, email: users.email })
            .from(enrollments)
            .innerJoin(students, eq(students.id, enrollments.studentId))
            .innerJoin(users, eq(users.id, students.userId))
            .where(and(eq(enrollments.batchId, c.batchId), eq(users.isActive, true)));

          if (people.length > 0) {
            const when = formatWhen(c.scheduledAt, env.APP_TIMEZONE);
            await tx.insert(emailOutbox).values(
              people.map((p) => {
                const m = classEmail({
                  orgName: t.name,
                  studentName: p.name,
                  title: c.title,
                  batchName: c.batchName,
                  when,
                  url: `${env.WEB_URL}/student/live`,
                });
                return { tenantId: t.id, toEmail: p.email, subject: m.subject, bodyText: m.text };
              }),
            );
          }
          // Marked even with no recipients, so an empty batch isn't re-checked every two minutes.
          await tx.update(liveClasses).set({ reminderSentAt: now }).where(eq(liveClasses.id, c.id));
          count += people.length;
        }
        return count;
      });
    } catch (e) {
      log.error(`class reminders failed for ${t.name}`, e);
    }
  }
  if (queued > 0) log.info(`class reminders: queued ${queued}`);
}
