import Link from "next/link";
import { Badge, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { LEAD_STATUS_LABEL, LEAD_STATUS_TONE } from "@/lib/admissions";
import { qs } from "@/lib/qs";
import type { CourseRow, MeritRow } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MeritPage({ searchParams }: { searchParams: Promise<{ courseId?: string }> }) {
  const sp = await searchParams;
  const courseId = sp.courseId && UUID.test(sp.courseId) ? sp.courseId : undefined;
  const [courses, rows] = await Promise.all([api<CourseRow[]>("/courses"), api<MeritRow[]>(`/leads/merit${qs({ courseId })}`)]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/admissions" className="text-sm text-ink-500 hover:underline">
          ← Admissions
        </Link>
        <h1 className="font-display mt-1 text-3xl font-semibold text-ink-950">Merit list</h1>
        <p className="text-sm text-ink-600">
          Open enquiries with an entrance score, highest first. Ties share a rank. Enter scores on each enquiry, then admit from the top down.
        </p>
      </div>

      <form method="get" className="flex gap-2">
        <select name="courseId" defaultValue={courseId ?? ""} className="rounded-xl border border-ink-200 bg-white/80 px-3 py-2 text-sm">
          <option value="">All courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="rounded-xl border border-ink-200 bg-white/70 px-4 py-2 text-sm hover:bg-white">Filter</button>
      </form>

      <Table head={["Rank", "Name", "Course", "Score", "Status"]}>
        {rows.length === 0 && (
          <tr>
            <td colSpan={5} className="px-4 py-6 text-ink-500">
              No scored enquiries yet.
            </td>
          </tr>
        )}
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-4 py-3">
              <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${r.rank === 1 ? "bg-marigold-400 text-ink-950" : "bg-ink-100 text-ink-700"}`}>
                {r.rank}
              </span>
            </td>
            <td className="px-4 py-3">
              <Link href={`/admin/admissions/${r.id}`} className="font-medium hover:underline">
                {r.name}
              </Link>
              <div className="text-xs text-ink-500">{r.phone}</div>
            </td>
            <td className="px-4 py-3 text-ink-600">{r.courseName ?? "—"}</td>
            <td className="px-4 py-3 font-semibold tabular-nums">{r.score}</td>
            <td className="px-4 py-3">
              <Badge tone={LEAD_STATUS_TONE[r.status as keyof typeof LEAD_STATUS_TONE] ?? "slate"}>{LEAD_STATUS_LABEL[r.status] ?? r.status}</Badge>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
