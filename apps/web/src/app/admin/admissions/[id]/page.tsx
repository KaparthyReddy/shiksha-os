import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, Label, inputClass } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { LEAD_STATUSES, LEAD_STATUS_LABEL, LEAD_STATUS_TONE } from "@/lib/admissions";
import { fmtDateTime } from "@/lib/date";
import type { BatchRow, CourseRow, LeadDetail } from "@/lib/types";
import { addNoteAction, convertLeadAction, updateLeadAction } from "../../admission-actions";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let lead: LeadDetail;
  try {
    lead = await api<LeadDetail>(`/leads/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const [courses, batches] = await Promise.all([api<CourseRow[]>("/courses"), api<BatchRow[]>("/batches")]);
  const admitted = lead.status === "admitted";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/admissions" className="text-sm text-ink-500 hover:underline">
            ← Admissions
          </Link>
          <h1 className="font-display mt-1 text-3xl font-semibold text-ink-950">{lead.name}</h1>
          <p className="text-sm text-ink-500">
            {lead.phone}
            {lead.email ? ` · ${lead.email}` : ""} · from {lead.source} · added {fmtDateTime(lead.createdAt)}
          </p>
        </div>
        <Badge tone={LEAD_STATUS_TONE[lead.status as keyof typeof LEAD_STATUS_TONE] ?? "slate"}>{LEAD_STATUS_LABEL[lead.status] ?? lead.status}</Badge>
      </div>

      {admitted && (
        <Card>
          <p className="text-sm text-ink-800">
            Admitted as <b>{lead.admissionNo}</b>.{" "}
            {lead.studentId && (
              <Link href={`/admin/students/${lead.studentId}`} className="font-medium text-aqua-700 hover:underline">
                Open the student
              </Link>
            )}
          </p>
        </Card>
      )}

      {lead.message && (
        <Card title="Their message">
          <p className="whitespace-pre-wrap text-sm text-ink-800">{lead.message}</p>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card title="Details">
            {admitted ? (
              <p className="text-sm text-ink-600">This enquiry has been admitted, so the details are locked. Use the notes to record anything further.</p>
            ) : (
              <ActionForm action={updateLeadAction} submitLabel="Save changes" className="grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="id" value={lead.id} />
                <Label text="Name">
                  <input name="name" defaultValue={lead.name} required className={inputClass} />
                </Label>
                <Label text="Status">
                  <select name="status" defaultValue={lead.status} className={inputClass}>
                    {LEAD_STATUSES.filter((s) => s !== "admitted").map((s) => (
                      <option key={s} value={s}>
                        {LEAD_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </Label>
                <Label text="Email">
                  <input name="email" type="email" defaultValue={lead.email ?? ""} className={inputClass} />
                </Label>
                <Label text="Parent or guardian">
                  <input name="guardianName" defaultValue={lead.guardianName ?? ""} className={inputClass} />
                </Label>
                <Label text="Course">
                  <select name="courseId" defaultValue={lead.courseId ?? ""} className={inputClass}>
                    <option value="">Not chosen</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Label>
                <Label text="Next follow-up">
                  <input name="nextFollowUpOn" type="date" defaultValue={lead.nextFollowUpOn ?? ""} className={inputClass} />
                </Label>
                <Label text="Entrance score">
                  <input name="entranceScore" type="number" step="any" min={0} max={10000} defaultValue={lead.entranceScore ?? ""} className={inputClass} />
                </Label>
              </ActionForm>
            )}
          </Card>

          {!admitted && (
            <Card title="Admit this student">
              {!lead.email ? (
                <p className="text-sm text-marigold-700">Add an email address above first. It becomes the student&apos;s sign-in.</p>
              ) : (
                <>
                  <p className="mb-3 text-sm text-ink-600">
                    Creates the student account, gives it an admission number (which is also the roll number) and enrolls it in the batch you choose.
                  </p>
                  <ActionForm action={convertLeadAction} submitLabel="Admit and create account">
                    <input type="hidden" name="id" value={lead.id} />
                    <Label text="Batch">
                      <select name="batchId" required defaultValue="" className={inputClass}>
                        <option value="" disabled>
                          Choose a batch
                        </option>
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.enrolled}
                            {b.capacity ? ` / ${b.capacity}` : ""})
                          </option>
                        ))}
                      </select>
                    </Label>
                  </ActionForm>
                </>
              )}
            </Card>
          )}
        </div>

        <Card title="Notes">
          <ActionForm action={addNoteAction} submitLabel="Add note">
            <input type="hidden" name="id" value={lead.id} />
            <textarea name="body" required rows={3} maxLength={2000} placeholder="Called the parent, will visit on Saturday…" className={inputClass} />
          </ActionForm>
          <div className="mt-5 divide-y divide-ink-900/5">
            {lead.notes.length === 0 && <p className="py-2 text-sm text-ink-500">No notes yet.</p>}
            {lead.notes.map((n) => (
              <div key={n.id} className="py-3 text-sm">
                <p className="whitespace-pre-wrap text-ink-800">{n.body}</p>
                <p className="mt-1 text-xs text-ink-500">
                  {n.authorName ?? "Staff"} · {fmtDateTime(n.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
