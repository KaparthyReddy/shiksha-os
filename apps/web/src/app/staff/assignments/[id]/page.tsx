import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, inputClass } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import { fmtSize } from "@/lib/format";
import type { AssignmentDetail } from "@/lib/types";
import { deleteAssignmentAction, gradeAssignmentAction } from "../../learn-actions";

export default async function AssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let a: AssignmentDetail;
  try {
    a = await api<AssignmentDetail>(`/assignments/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const submitted = a.roster.filter((r) => r.submitted).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/staff/assignments" className="text-sm text-ink-500 hover:underline">
            ← Assignments
          </Link>
          <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">{a.title}</h1>
          <p className="text-sm text-ink-500">
            {a.batchName} · due {fmtDateTime(a.dueAt)} · out of {a.maxMarks}
            {a.allowLate ? " · late work accepted" : ""}
          </p>
        </div>
        {submitted === 0 && (
          <ActionForm action={deleteAssignmentAction} submitLabel="Delete assignment" variant="danger" inline confirm="Delete this assignment?">
            <input type="hidden" name="id" value={a.id} />
          </ActionForm>
        )}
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

      <section className="space-y-3">
        <h2 className="text-sm font-medium uppercase tracking-[0.14em] text-ink-500">
          Students ({submitted} of {a.roster.length} submitted)
        </h2>
        {a.roster.map((r) => (
          <Card key={r.studentId}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-medium">{r.name}</span> <span className="text-xs text-ink-500">{r.rollNo}</span>
              </div>
              <div className="flex items-center gap-2">
                {r.late && <Badge tone="amber">late</Badge>}
                {!r.submitted ? <Badge>Not submitted</Badge> : r.score !== null ? <Badge tone="green">{r.score} / {a.maxMarks}</Badge> : <Badge tone="amber">Needs grading</Badge>}
              </div>
            </div>

            {r.submitted && (
              <div className="mt-3 space-y-3">
                <div className="text-xs text-ink-500">Submitted {fmtDateTime(r.submittedAt)}</div>
                {r.textAnswer && <p className="whitespace-pre-wrap rounded-xl bg-white/50 p-3 text-sm">{r.textAnswer}</p>}
                {r.file && (
                  <a href={r.file.url} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-aqua-700 hover:underline">
                    {r.file.name} ({fmtSize(r.file.size)})
                  </a>
                )}
                <ActionForm action={gradeAssignmentAction} submitLabel={r.score === null ? "Save grade" : "Update grade"} className="grid gap-3 sm:grid-cols-[120px_1fr]">
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="studentId" value={r.studentId} />
                  <label className="block text-sm font-medium">
                    Score
                    <input name="score" type="number" step="any" min={0} max={a.maxMarks} required defaultValue={r.score ?? ""} className={inputClass} />
                  </label>
                  <label className="block text-sm font-medium">
                    Feedback (optional)
                    <input name="feedback" defaultValue={r.feedback ?? ""} maxLength={2000} className={inputClass} />
                  </label>
                </ActionForm>
              </div>
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}
