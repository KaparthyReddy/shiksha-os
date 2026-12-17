import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, Table, inputClass } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import { MOVE_LABEL, NEXT, STATUS_LABEL, STATUS_TONE } from "@/lib/placements";
import type { DriveDetail } from "@/lib/types";
import { addApplicantAction, closeDriveAction, deleteDriveAction, moveApplicantAction, reopenDriveAction } from "../../placement-actions";

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

export default async function DrivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let d: DriveDetail;
  try {
    d = await api<DriveDetail>(`/drives/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const rules = [d.minPercentage !== null ? `exam average at least ${d.minPercentage}%` : null, d.minAttendance !== null ? `attendance at least ${d.minAttendance}%` : null]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/placements" className="text-sm text-ink-500 hover:underline">
            ← Placements
          </Link>
          <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">
            {d.companyName}: {d.title}
          </h1>
          <p className="text-sm text-ink-500">
            {[d.packageText, d.location].filter(Boolean).join(" · ") || "No package or location given"} · apply by {fmtDateTime(d.deadlineAt)}
          </p>
        </div>
        {d.open ? <Badge tone="green">Open</Badge> : <Badge>Closed</Badge>}
      </div>

      <Card title="Eligibility">
        <p className="text-sm text-ink-700">{rules ? `Students need ${rules}.` : "No academic requirements."}</p>
        <p className="mt-1 text-sm text-ink-600">
          Open to: {d.batches.length > 0 ? d.batches.map((b) => b.name).join(", ") : "every batch"}.
        </p>
        {d.description && <p className="mt-3 whitespace-pre-wrap text-sm text-ink-700">{d.description}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {d.closedAt ? (
            <ActionForm action={reopenDriveAction} submitLabel="Reopen drive" variant="plain" inline>
              <input type="hidden" name="id" value={d.id} />
            </ActionForm>
          ) : (
            <ActionForm action={closeDriveAction} submitLabel="Close drive" variant="plain" inline confirm="Close this drive to new applications?">
              <input type="hidden" name="id" value={d.id} />
            </ActionForm>
          )}
          {d.applicants.length === 0 && (
            <ActionForm action={deleteDriveAction} submitLabel="Delete drive" variant="danger" inline confirm="Delete this drive?">
              <input type="hidden" name="id" value={d.id} />
            </ActionForm>
          )}
        </div>
      </Card>

      <Card title="Add a student by hand">
        <ActionForm action={addApplicantAction} submitLabel="Add student" inline>
          <input type="hidden" name="driveId" value={d.id} />
          <input name="rollNo" required placeholder="Roll number" className={`${inputClass} !mt-0 w-44`} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="override" className="h-4 w-4 accent-ink-900" />
            Add even if not eligible
          </label>
        </ActionForm>
      </Card>

      <Table head={["Student", "Exam avg", "Attendance", "Applied", "Status", ""]}>
        {d.applicants.length === 0 && (
          <tr>
            <td colSpan={6} className="px-4 py-6 text-ink-500">
              Nobody has applied yet.
            </td>
          </tr>
        )}
        {d.applicants.map((a) => (
          <tr key={a.id}>
            <td className="px-4 py-3">
              <div className="font-medium">{a.name}</div>
              <div className="text-xs text-ink-500">{a.rollNo}</div>
            </td>
            <td className="px-4 py-3">{pct(a.percentage)}</td>
            <td className="px-4 py-3">{pct(a.attendance)}</td>
            <td className="px-4 py-3 text-xs text-ink-600">{fmtDateTime(a.appliedAt)}</td>
            <td className="px-4 py-3">
              <span className="flex flex-wrap gap-1">
                <Badge tone={STATUS_TONE[a.status as keyof typeof STATUS_TONE] ?? "slate"}>{STATUS_LABEL[a.status] ?? a.status}</Badge>
                {a.overridden && <Badge tone="amber">added by override</Badge>}
              </span>
            </td>
            <td className="px-4 py-3">
              <div className="flex flex-wrap justify-end gap-2">
                {(NEXT[a.status] ?? []).map((to) => (
                  <ActionForm
                    key={to}
                    action={moveApplicantAction}
                    submitLabel={MOVE_LABEL[to] ?? to}
                    variant={to === "rejected" ? "plain" : "primary"}
                    inline
                    confirm={to === "rejected" ? `Reject ${a.name}?` : undefined}
                  >
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="driveId" value={d.id} />
                    <input type="hidden" name="status" value={to} />
                  </ActionForm>
                ))}
              </div>
            </td>
          </tr>
        ))}
      </Table>
      <p className="text-xs text-ink-500">Exam average and attendance are the student&apos;s numbers at the moment they applied.</p>
    </div>
  );
}
