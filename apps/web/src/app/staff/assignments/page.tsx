import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import FileUpload from "@/components/FileUpload";
import { Card, Label, Table, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import type { AssignmentListRow, BatchRow } from "@/lib/types";
import { createAssignmentAction } from "../learn-actions";

export default async function AssignmentsPage() {
  const [list, batches] = await Promise.all([api<AssignmentListRow[]>("/assignments"), api<BatchRow[]>("/batches")]);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-ink-950 font-semibold">Assignments</h1>

      <Card title="New assignment">
        {batches.length === 0 ? (
          <p className="text-sm text-ink-500">You aren&apos;t assigned to any batch yet.</p>
        ) : (
          <ActionForm action={createAssignmentAction} submitLabel="Create assignment" className="grid gap-4 sm:grid-cols-2">
            <Label text="Batch">
              <select name="batchId" required defaultValue="" className={inputClass}>
                <option value="" disabled>
                  Choose a batch
                </option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Label>
            <Label text="Title">
              <input name="title" required className={inputClass} />
            </Label>
            <Label text="Deadline">
              <input name="dueAt" type="datetime-local" required className={inputClass} />
            </Label>
            <Label text="Maximum marks">
              <input name="maxMarks" type="number" min={1} max={1000} step="any" defaultValue={100} required className={inputClass} />
            </Label>
            <div className="sm:col-span-2">
              <Label text="Instructions (optional)">
                <textarea name="instructions" rows={3} maxLength={5000} className={inputClass} />
              </Label>
            </div>
            <div className="sm:col-span-2">
              <FileUpload name="attachmentFileId" label="Attachment (optional)" hint="A worksheet or reference file for the students." />
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="allowLate" className="h-4 w-4 accent-ink-900" />
              Accept late submissions (they are flagged as late)
            </label>
          </ActionForm>
        )}
      </Card>

      <Table head={["Assignment", "Batch", "Deadline", "Max", "Submitted", "Graded"]}>
        {list.length === 0 && (
          <tr>
            <td colSpan={6} className="px-4 py-6 text-ink-500">
              No assignments yet.
            </td>
          </tr>
        )}
        {list.map((a) => (
          <tr key={a.id}>
            <td className="px-4 py-3 font-medium">
              <Link href={`/staff/assignments/${a.id}`} className="hover:underline">
                {a.title}
              </Link>
            </td>
            <td className="px-4 py-3 text-ink-600">{a.batchName}</td>
            <td className="px-4 py-3 text-xs text-ink-600">{fmtDateTime(a.dueAt)}</td>
            <td className="px-4 py-3">{a.maxMarks}</td>
            <td className="px-4 py-3">
              {a.submitted} / {a.enrolled}
            </td>
            <td className="px-4 py-3">{a.graded}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
