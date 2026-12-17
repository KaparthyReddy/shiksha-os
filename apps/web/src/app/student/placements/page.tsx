import ActionForm from "@/components/ActionForm";
import { Badge, Card } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/placements";
import type { MyDrive } from "@/lib/types";
import { applyAction, withdrawAction } from "../placement-actions";

export default async function StudentPlacements() {
  const drives = await api<MyDrive[]>("/me/drives");

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-ink-950 font-semibold">Placements</h1>
      {drives.length === 0 && <p className="text-sm text-ink-500">No drives right now.</p>}

      {drives.map((d) => (
        <Card key={d.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-semibold">
                {d.companyName}: {d.title}
              </div>
              <div className="text-xs text-ink-500">
                {[d.packageText, d.location].filter(Boolean).join(" · ") || "Details to follow"} · apply by {fmtDateTime(d.deadlineAt)}
              </div>
            </div>
            {d.application ? (
              <Badge tone={STATUS_TONE[d.application.status as keyof typeof STATUS_TONE] ?? "slate"}>
                {STATUS_LABEL[d.application.status] ?? d.application.status}
              </Badge>
            ) : !d.open ? (
              <Badge>Closed</Badge>
            ) : d.eligible ? (
              <Badge tone="green">You&apos;re eligible</Badge>
            ) : (
              <Badge tone="red">Not eligible</Badge>
            )}
          </div>

          {d.description && <p className="mt-3 whitespace-pre-wrap text-sm text-ink-700">{d.description}</p>}

          {(d.minPercentage !== null || d.minAttendance !== null) && (
            <p className="mt-2 text-xs text-ink-500">
              Requirements:{" "}
              {[d.minPercentage !== null ? `exam average ${d.minPercentage}%` : null, d.minAttendance !== null ? `attendance ${d.minAttendance}%` : null]
                .filter(Boolean)
                .join(" and ")}
              .
            </p>
          )}

          {!d.application && d.open && !d.eligible && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-danger-600">
              {d.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}

          <div className="mt-4">
            {!d.application && d.open && d.eligible && (
              <ActionForm action={applyAction} submitLabel="Apply" inline>
                <input type="hidden" name="id" value={d.id} />
              </ActionForm>
            )}
            {d.application?.status === "applied" && (
              <ActionForm action={withdrawAction} submitLabel="Withdraw application" variant="plain" inline confirm="Withdraw your application?">
                <input type="hidden" name="id" value={d.id} />
              </ActionForm>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
