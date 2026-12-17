import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, Label, Table, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import type { BatchRow, DriveRow } from "@/lib/types";
import { createDriveAction } from "../placement-actions";

export default async function PlacementsPage() {
  const [drives, batches] = await Promise.all([api<DriveRow[]>("/drives"), api<BatchRow[]>("/batches")]);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-ink-950 font-semibold">Placements</h1>

      <Card title="Post a drive">
        <ActionForm action={createDriveAction} submitLabel="Post drive" className="grid gap-4 sm:grid-cols-2">
          <Label text="Company">
            <input name="companyName" required className={inputClass} />
          </Label>
          <Label text="Role">
            <input name="title" required placeholder="Software engineer" className={inputClass} />
          </Label>
          <Label text="Package (optional)">
            <input name="packageText" placeholder="6 to 8 LPA" className={inputClass} />
          </Label>
          <Label text="Location (optional)">
            <input name="location" className={inputClass} />
          </Label>
          <Label text="Apply by">
            <input name="deadlineAt" type="datetime-local" required className={inputClass} />
          </Label>
          <div />
          <Label text="Minimum exam average % (optional)">
            <input name="minPercentage" type="number" min={0} max={100} step="any" className={inputClass} />
          </Label>
          <Label text="Minimum attendance % (optional)">
            <input name="minAttendance" type="number" min={0} max={100} step="any" className={inputClass} />
          </Label>
          <div className="sm:col-span-2">
            <div className="text-sm font-medium">Open to these batches</div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {batches.map((b) => (
                <label key={b.id} className="flex items-center gap-2">
                  <input type="checkbox" name="batchId" value={b.id} className="h-4 w-4 accent-ink-900" />
                  {b.name}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-ink-500">Leave all unticked to open it to every batch.</p>
          </div>
          <div className="sm:col-span-2">
            <Label text="Description (optional)">
              <textarea name="description" rows={3} maxLength={5000} className={inputClass} />
            </Label>
          </div>
        </ActionForm>
      </Card>

      <Table head={["Drive", "Deadline", "Rules", "Applicants", "Placed", "Status"]}>
        {drives.length === 0 && (
          <tr>
            <td colSpan={6} className="px-4 py-6 text-ink-500">
              No drives yet.
            </td>
          </tr>
        )}
        {drives.map((d) => (
          <tr key={d.id}>
            <td className="px-4 py-3">
              <Link href={`/admin/placements/${d.id}`} className="font-medium hover:underline">
                {d.companyName}
              </Link>
              <div className="text-xs text-ink-500">
                {d.title}
                {d.packageText ? ` · ${d.packageText}` : ""}
              </div>
            </td>
            <td className="px-4 py-3 text-xs text-ink-600">{fmtDateTime(d.deadlineAt)}</td>
            <td className="px-4 py-3 text-xs text-ink-600">
              {d.minPercentage === null && d.minAttendance === null
                ? "None"
                : [d.minPercentage !== null ? `exam ≥ ${d.minPercentage}%` : null, d.minAttendance !== null ? `attendance ≥ ${d.minAttendance}%` : null]
                    .filter(Boolean)
                    .join(", ")}
            </td>
            <td className="px-4 py-3">{d.applicants}</td>
            <td className="px-4 py-3">{d.placed}</td>
            <td className="px-4 py-3">{d.open ? <Badge tone="green">Open</Badge> : <Badge>Closed</Badge>}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
