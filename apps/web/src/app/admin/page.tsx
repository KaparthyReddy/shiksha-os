import { api } from "@/lib/api";
import { inr } from "@/lib/format";
import type { BatchRow, FeesSummary, Paged } from "@/lib/types";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl glass p-4">
      <div className="text-xs uppercase tracking-[0.14em] text-ink-500">{label}</div>
      <div className="font-display mt-2 text-4xl font-semibold tabular-nums text-ink-950">{value}</div>
      {hint && <div className="mt-1 text-xs text-ink-500">{hint}</div>}
    </div>
  );
}

export default async function AdminHome() {
  const [students, faculty, batches, fees] = await Promise.all([
    api<Paged<unknown>>("/students?pageSize=1"),
    api<Paged<unknown>>("/faculty?pageSize=1"),
    api<BatchRow[]>("/batches"),
    api<FeesSummary>("/fees/summary"),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl text-ink-950 font-semibold">Dashboard</h1>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={String(students.total)} />
        <Stat label="Faculty" value={String(faculty.total)} />
        <Stat label="Batches" value={String(batches.length)} />
        <Stat label="Overdue invoices" value={String(fees.overdueCount)} />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Stat label="Invoiced" value={inr(fees.invoicedPaise)} />
        <Stat label="Collected" value={inr(fees.collectedPaise)} />
        <Stat label="Pending" value={inr(fees.pendingPaise)} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-[0.14em] text-ink-500">Batch occupancy</h2>
        <div className="divide-y divide-ink-900/5 rounded-2xl glass">
          {batches.length === 0 && <p className="p-4 text-sm text-ink-500">No batches yet.</p>}
          {batches.map((b) => {
            const pct = b.capacity ? Math.min(100, Math.round((b.enrolled / b.capacity) * 100)) : null;
            return (
              <div key={b.id} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <div className="truncate font-medium">{b.name}</div>
                  <div className="text-xs text-ink-500">{b.courseName}</div>
                </div>
                <div className="w-48 shrink-0 text-right text-sm">
                  {b.enrolled}
                  {b.capacity ? ` / ${b.capacity}` : ""} students
                  {pct !== null && (
                    <div className="mt-1 h-1.5 rounded bg-ink-100">
                      <div className="h-1.5 rounded aurora-fill" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
