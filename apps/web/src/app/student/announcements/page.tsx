import ActionForm from "@/components/ActionForm";
import { Badge, Card } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import type { MyAnnouncements } from "@/lib/types";
import { markAllReadAction, markReadAction } from "../announce-actions";

export default async function StudentAnnouncements() {
  const data = await api<MyAnnouncements>("/me/announcements");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-ink-950 font-semibold">Announcements</h1>
        {data.unread > 0 && (
          <ActionForm action={markAllReadAction} submitLabel={`Mark all ${data.unread} as read`} variant="plain" inline />
        )}
      </div>

      {data.items.length === 0 && <p className="text-sm text-ink-500">No announcements yet.</p>}
      {data.items.map((a) => (
        <Card key={a.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-medium">
                {!a.read && <span aria-label="Unread" className="inline-block h-2 w-2 rounded-full bg-ink-900" />}
                {a.title}
              </div>
              <div className="text-xs text-ink-500">
                {a.authorName ?? "Staff"} · {fmtDateTime(a.createdAt)} · {a.batchName ?? "Everyone"}
              </div>
            </div>
            {a.read ? (
              <Badge>Read</Badge>
            ) : (
              <ActionForm action={markReadAction} submitLabel="Mark as read" variant="plain" inline>
                <input type="hidden" name="id" value={a.id} />
              </ActionForm>
            )}
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-ink-700">{a.body}</p>
        </Card>
      ))}
    </div>
  );
}
