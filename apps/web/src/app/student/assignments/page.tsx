import Link from "next/link";
import { Badge, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import type { MyAssignmentRow } from "@/lib/types";

const tone = { graded: "green", submitted: "slate", overdue: "red", open: "amber" } as const;
const label = { graded: "Graded", submitted: "Submitted", overdue: "Overdue", open: "To do" } as const;

export default async function StudentAssignments() {
  const list = await api<MyAssignmentRow[]>("/me/assignments");
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-ink-950 font-semibold">Assignments</h1>
      <Table head={["Assignment", "Batch", "Deadline", "Status", "Marks"]}>
        {list.length === 0 && (
          <tr>
            <td colSpan={5} className="px-4 py-6 text-ink-500">
              No assignments yet.
            </td>
          </tr>
        )}
        {list.map((a) => (
          <tr key={a.id}>
            <td className="px-4 py-3 font-medium">
              <Link href={`/student/assignments/${a.id}`} className="hover:underline">
                {a.title}
              </Link>
            </td>
            <td className="px-4 py-3 text-ink-600">{a.batchName}</td>
            <td className="px-4 py-3 text-xs text-ink-600">{fmtDateTime(a.dueAt)}</td>
            <td className="px-4 py-3">
              <span className="flex gap-1">
                <Badge tone={tone[a.state]}>{label[a.state]}</Badge>
                {a.late && <Badge tone="amber">late</Badge>}
              </span>
            </td>
            <td className="px-4 py-3">{a.score === null ? "—" : `${a.score} / ${a.maxMarks}`}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
