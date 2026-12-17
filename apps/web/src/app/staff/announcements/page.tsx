import ActionForm from "@/components/ActionForm";
import { Badge, Card, Label, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import type { AnnouncementRow, BatchRow, Me } from "@/lib/types";
import { deleteAnnouncementAction, postAnnouncementAction } from "../announce-actions";

export default async function AnnouncementsPage() {
  const [me, batches, list] = await Promise.all([
    api<Me>("/auth/me"),
    api<BatchRow[]>("/batches"),
    api<AnnouncementRow[]>("/announcements"),
  ]);
  const admin = me.role === "admin";

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-ink-950 font-semibold">Announcements</h1>

      <Card title="Post an announcement">
        {!admin && batches.length === 0 ? (
          <p className="text-sm text-ink-500">You aren&apos;t assigned to any batch yet. An admin can assign you from the batch page.</p>
        ) : (
          <ActionForm action={postAnnouncementAction} submitLabel="Post announcement">
            <Label text="Audience">
              <select name="batchId" required={!admin} defaultValue={admin ? "" : batches[0]?.id} className={inputClass}>
                {admin && <option value="">Everyone (all students)</option>}
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Label>
            <Label text="Title">
              <input name="title" required maxLength={160} className={inputClass} />
            </Label>
            <Label text="Message">
              <textarea name="body" required rows={5} maxLength={5000} className={inputClass} />
            </Label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="sendEmail" className="h-4 w-4 accent-ink-900" />
              Also email it to the students (up to 2,000 at a time)
            </label>
          </ActionForm>
        )}
      </Card>

      <section className="space-y-3">
        {list.length === 0 && <p className="text-sm text-ink-500">Nothing posted yet.</p>}
        {list.map((a) => (
          <Card key={a.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">{a.title}</div>
                <div className="text-xs text-ink-500">
                  {a.authorName ?? "Staff"} · {fmtDateTime(a.createdAt)} · {a.batchName ?? "Everyone"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="slate">
                  {a.readCount} of {a.audienceSize} read
                </Badge>
                {a.emailedCount > 0 && <Badge tone="green">{a.emailedCount} emailed</Badge>}
                <ActionForm action={deleteAnnouncementAction} submitLabel="Delete" variant="plain" inline confirm="Delete this announcement?">
                  <input type="hidden" name="id" value={a.id} />
                </ActionForm>
              </div>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm text-ink-700">{a.body}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}
