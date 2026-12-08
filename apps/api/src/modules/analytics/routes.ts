import type { FastifyInstance } from "fastify";
import { attendance, batches, courses, enrollments, eq, asc, inArray, sql } from "@shiksha/db";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { requireBatchAccess, teacherBatchScope } from "../../core/batch-access";
import { idParams } from "../../core/http";
import { env } from "../../env";
import { dateInZone } from "../live/calc";
import { ATTENTION_ATTENDANCE, ATTENTION_EXAM, lastMonths, needsAttention, percent } from "./calc";

const staff = requireRole("admin", "teacher");
const admin = requireRole("admin");
const rows = <T>(r: unknown) => r as T[];

/** One row per finished exam attempt: the student and the score as a percentage of the exam's total marks. Released exams only. */
const SESSION_PCT = sql`
  select s.student_id, (s.score / nullif(m.max_score, 0) * 100)::float8 as pct
  from exam_sessions s
  join exams x on x.id = s.exam_id and x.results_released
  join (
    select eq.exam_id, sum(q.marks)::float8 as max_score
    from exam_questions eq join questions q on q.id = eq.question_id
    group by eq.exam_id
  ) m on m.exam_id = s.exam_id
  where s.status in ('submitted', 'expired') and s.score is not null`;

const thresholds = { attendance: ATTENTION_ATTENDANCE, exam: ATTENTION_EXAM };

export async function analyticsRoutes(app: FastifyInstance) {
  // ======================= Per batch =======================
  app.get("/analytics/academics", { preHandler: staff }, async (req) =>
    inTenant(req, async (tx) => {
      const bs = await tx
        .select({ id: batches.id, name: batches.name, courseName: courses.name })
        .from(batches)
        .innerJoin(courses, eq(courses.id, batches.courseId))
        .where(teacherBatchScope(tx, req.auth!))
        .orderBy(asc(batches.name));
      if (bs.length === 0) return { thresholds, batches: [] };

      const ids = bs.map((b) => b.id);
      const idList = sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `);

      const counts = await tx
        .select({ batchId: enrollments.batchId, n: sql<number>`count(*)::int` })
        .from(enrollments)
        .where(inArray(enrollments.batchId, ids))
        .groupBy(enrollments.batchId);
      const att = await tx
        .select({
          batchId: attendance.batchId,
          attended: sql<number>`count(*) filter (where ${attendance.status} in ('present', 'late'))::int`,
          counted: sql<number>`count(*) filter (where ${attendance.status} in ('present', 'late', 'absent'))::int`,
        })
        .from(attendance)
        .where(inArray(attendance.batchId, ids))
        .groupBy(attendance.batchId);
      const exam = rows<{ batch_id: string; avg: number | null }>(
        await tx.execute(sql`
          select en.batch_id, round(avg(sp.pct)::numeric, 1)::float8 as avg
          from enrollments en
          join (${SESSION_PCT}) sp on sp.student_id = en.student_id
          where en.batch_id in (${idList})
          group by en.batch_id`),
      );

      return {
        thresholds,
        batches: bs.map((b) => {
          const a = att.find((x) => x.batchId === b.id);
          return {
            id: b.id,
            name: b.name,
            courseName: b.courseName,
            students: counts.find((c) => c.batchId === b.id)?.n ?? 0,
            attendancePercentage: a ? percent(a.attended, a.counted) : null,
            examAverage: exam.find((e) => e.batch_id === b.id)?.avg ?? null,
          };
        }),
      };
    }),
  );

  app.get("/analytics/batches/:id", { preHandler: staff }, async (req) => {
    const { id } = idParams.parse(req.params);
    return inTenant(req, async (tx) => {
      await requireBatchAccess(tx, req.auth!, id);
      const [b] = await tx.select({ id: batches.id, name: batches.name }).from(batches).where(eq(batches.id, id)).limit(1);

      const list = rows<{ student_id: string; name: string; roll_no: string; attendance: number | null; exam: number | null }>(
        await tx.execute(sql`
          select st.id as student_id, u.name, st.roll_no,
                 case when a.counted > 0 then round((a.attended::numeric / a.counted * 100), 1)::float8 end as attendance,
                 round(e.avg::numeric, 1)::float8 as exam
          from enrollments en
          join students st on st.id = en.student_id
          join users u on u.id = st.user_id
          left join (
            select student_id,
                   count(*) filter (where status in ('present', 'late')) as attended,
                   count(*) filter (where status in ('present', 'late', 'absent')) as counted
            from attendance where batch_id = ${id}::uuid group by student_id
          ) a on a.student_id = st.id
          left join (
            select student_id, avg(pct) as avg from (${SESSION_PCT}) q group by student_id
          ) e on e.student_id = st.id
          where en.batch_id = ${id}::uuid
          order by st.roll_no`),
      );

      const students = list
        .map((r) => ({
          studentId: r.student_id,
          name: r.name,
          rollNo: r.roll_no,
          attendance: r.attendance,
          exam: r.exam,
          attention: needsAttention(r.attendance, r.exam),
        }))
        .sort((x, y) => Number(y.attention) - Number(x.attention));
      return { batch: b, thresholds, students };
    });
  });

  // ======================= Revenue (admin) =======================
  app.get("/analytics/revenue", { preHandler: admin }, async (req) =>
    inTenant(req, async (tx) => {
      const tz = env.APP_TIMEZONE;
      const months = lastMonths(dateInZone(new Date(), tz).slice(0, 7), 12);

      const invoiced = rows<{ month: string; total: number }>(
        await tx.execute(sql`
          select to_char(date_trunc('month', i.created_at at time zone ${tz}), 'YYYY-MM') as month,
                 coalesce(sum(i.amount_paise), 0)::float8 as total
          from invoices i where i.status <> 'void' group by 1`),
      );
      const collected = rows<{ month: string; total: number }>(
        await tx.execute(sql`
          select to_char(date_trunc('month', p.received_at at time zone ${tz}), 'YYYY-MM') as month,
                 coalesce(sum(p.amount_paise), 0)::float8 as total
          from payments p group by 1`),
      );
      const [owed] = rows<{ outstanding: number; overdue: number }>(
        await tx.execute(sql`
          select
            coalesce(sum(i.amount_paise - coalesce(p.paid, 0)) filter (where i.status in ('pending', 'partial')), 0)::float8 as outstanding,
            coalesce(sum(i.amount_paise - coalesce(p.paid, 0)) filter (where i.status in ('pending', 'partial') and i.due_on < (now() at time zone ${tz})::date), 0)::float8 as overdue
          from invoices i
          left join (select invoice_id, sum(amount_paise) as paid from payments group by invoice_id) p on p.invoice_id = i.id`),
      );

      const pick = (list: { month: string; total: number }[], m: string) => list.find((r) => r.month === m)?.total ?? 0;
      const series = months.map((m) => ({ month: m, invoicedPaise: pick(invoiced, m), collectedPaise: pick(collected, m) }));
      return {
        months: series,
        invoicedPaise: series.reduce((s, r) => s + r.invoicedPaise, 0),
        collectedPaise: series.reduce((s, r) => s + r.collectedPaise, 0),
        outstandingPaise: owed?.outstanding ?? 0,
        overduePaise: owed?.overdue ?? 0,
      };
    }),
  );
}
