import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import FileUpload from "@/components/FileUpload";
import { Badge, Card, inputClass } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import { fmtSize } from "@/lib/format";
import type { MyAssignmentDetail } from "@/lib/types";
import { submitAssignmentAction } from "../../../learn/actions";

export default async function StudentAssignment({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let a: MyAssignmentDetail;
  try {
    a = await api<MyAssignmentDetail>(`/me/assignments/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const s = a.submission;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/student/assignments" className="text-sm text-ink-500 hover:underline">
          ← Assignments
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">{a.title}</h1>
        <p className="text-sm text-ink-500">
          {a.batchName} · due {fmtDateTime(a.dueAt)} · out of {a.maxMarks}
          {a.allowLate ? " · late work accepted" : ""}
        </p>
      </div>

      {(a.instructions || a.attachment) && (
        <Card title="Instructions">
          {a.instructions && <p className="whitespace-pre-wrap text-sm">{a.instructions}</p>}
          {a.attachment && (
            <a href={a.attachment.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm text-aqua-700 hover:underline">
              {a.attachment.name} ({fmtSize(a.attachment.size)})
            </a>
          )}
        </Card>
      )}

      {s?.score !== null && s?.score !== undefined && (
        <Card title="Your grade">
          <div className="text-2xl font-semibold">
            {s.score} <span className="text-base font-normal text-ink-500">/ {a.maxMarks}</span>
          </div>
          {s.feedback && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-700">{s.feedback}</p>}
        </Card>
      )}

      <Card title={s ? "Your submission" : "Submit your work"}>
        {s && (
          <div className="mb-4 space-y-2 text-sm">
            <div className="flex items-center gap-2 text-xs text-ink-500">
              Submitted {fmtDateTime(s.submittedAt)} {s.late && <Badge tone="amber">late</Badge>}
            </div>
            {s.file && (
              <a href={s.file.url} target="_blank" rel="noopener noreferrer" className="text-aqua-700 hover:underline">
                {s.file.name} ({fmtSize(s.file.size)})
              </a>
            )}
          </div>
        )}

        {a.canSubmit ? (
          <ActionForm action={submitAssignmentAction} submitLabel={s ? "Update submission" : "Submit"}>
            <input type="hidden" name="id" value={a.id} />
            <label className="block text-sm font-medium">
              Your answer
              <textarea name="textAnswer" rows={6} maxLength={10000} defaultValue={s?.textAnswer ?? ""} className={inputClass} />
            </label>
            <FileUpload name="fileId" label={s?.file ? "Replace the file (optional)" : "Attach a file (optional)"} hint="PDF, image, document or zip, up to 100 MB." />
            {s?.file && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="keepFile" defaultChecked className="h-4 w-4 accent-ink-900" />
                Keep my current file unless I attach a new one
              </label>
            )}
            {a.state === "overdue" && <p className="text-xs text-marigold-700">The deadline has passed. This will be marked late.</p>}
          </ActionForm>
        ) : (
          <p className="text-sm text-ink-600">
            {s?.score !== null && s?.score !== undefined
              ? "This submission has been graded, so it can't be changed."
              : "The deadline has passed, and this assignment doesn't accept late work."}
          </p>
        )}
      </Card>
    </div>
  );
}
