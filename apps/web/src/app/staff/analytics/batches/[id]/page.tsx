import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Table } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type { BatchAnalytics } from "@/lib/types";

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

export default async function BatchAnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let data: BatchAnalytics;
  try {
    data = await api<BatchAnalytics>(`/analytics/batches/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const flagged = data.students.filter((s) => s.attention).length;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/staff/analytics" className="text-sm text-ink-500 hover:underline">
          ← Analytics
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">{data.batch.name}</h1>
        <p className="text-sm text-ink-500">
          {flagged} of {data.students.length} students need attention (attendance under {data.thresholds.attendance}% or exam average under {data.thresholds.exam}%).
        </p>
      </div>

      <Table head={["Roll no.", "Student", "Attendance", "Exam average", ""]}>
        {data.students.length === 0 && (
          <tr>
            <td colSpan={5} className="px-4 py-6 text-ink-500">
              No students are enrolled in this batch.
            </td>
          </tr>
        )}
        {data.students.map((s) => (
          <tr key={s.studentId} className={s.attention ? "bg-danger-600/5" : ""}>
            <td className="px-4 py-3">{s.rollNo}</td>
            <td className="px-4 py-3 font-medium">
              <Link href={`/staff/analytics/students/${s.studentId}`} className="hover:underline">
                {s.name}
              </Link>
            </td>
            <td className="px-4 py-3">{pct(s.attendance)}</td>
            <td className="px-4 py-3">{pct(s.exam)}</td>
            <td className="px-4 py-3">{s.attention && <Badge tone="red">Needs attention</Badge>}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
