import Link from "next/link";
import { Table } from "@/components/ui";
import Bar from "@/components/Bar";
import { api } from "@/lib/api";
import type { AcademicsOverview, Me } from "@/lib/types";

export default async function AnalyticsPage() {
  const [me, data] = await Promise.all([api<Me>("/auth/me"), api<AcademicsOverview>("/analytics/academics")]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-ink-950 font-semibold">Analytics</h1>
        {me.role === "admin" && (
          <Link href="/staff/analytics/revenue" className="rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70">
            Revenue
          </Link>
        )}
      </div>

      <Table head={["Batch", "Students", "Attendance", "Exam average", ""]}>
        {data.batches.length === 0 && (
          <tr>
            <td colSpan={5} className="px-4 py-6 text-ink-500">
              No batches to show. Teachers see the batches they are assigned to.
            </td>
          </tr>
        )}
        {data.batches.map((b) => (
          <tr key={b.id}>
            <td className="px-4 py-3">
              <div className="font-medium">{b.name}</div>
              <div className="text-xs text-ink-500">{b.courseName}</div>
            </td>
            <td className="px-4 py-3">{b.students}</td>
            <td className="w-56 px-4 py-3">
              {b.attendancePercentage === null ? (
                <span className="text-ink-500">No data</span>
              ) : (
                <Bar label="" value={b.attendancePercentage} text={`${b.attendancePercentage}%`} tone={b.attendancePercentage < data.thresholds.attendance ? "red" : "green"} />
              )}
            </td>
            <td className="w-56 px-4 py-3">
              {b.examAverage === null ? (
                <span className="text-ink-500">No data</span>
              ) : (
                <Bar label="" value={b.examAverage} text={`${b.examAverage}%`} tone={b.examAverage < data.thresholds.exam ? "red" : "indigo"} />
              )}
            </td>
            <td className="px-4 py-3 text-right">
              <Link href={`/staff/analytics/batches/${b.id}`} className="text-sm text-aqua-700 hover:underline">
                Students
              </Link>
            </td>
          </tr>
        ))}
      </Table>
      <p className="text-xs text-ink-500">
        Attendance counts late as attended and leaves excused days out. Exam average covers released exams only. Red means below {data.thresholds.attendance}% attendance or {data.thresholds.exam}% exam average.
      </p>
    </div>
  );
}
