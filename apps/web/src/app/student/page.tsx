import Link from "next/link";
import { api } from "@/lib/api";
import { inr } from "@/lib/format";
import type { MyExam, MyInvoice } from "@/lib/types";

const badge: Record<string, string> = {
  open: "bg-aqua-100 text-aqua-700",
  in_progress: "bg-aqua-100 text-aqua-700",
  upcoming: "bg-ink-100 text-ink-700",
  submitted: "bg-iris-300/30 text-ink-700",
  expired: "bg-marigold-300/40 text-marigold-700",
  missed: "bg-danger-600/10 text-danger-600",
};

export default async function StudentHome() {
  const [exams, invoices] = await Promise.all([api<MyExam[]>("/me/exams"), api<MyInvoice[]>("/me/invoices")]);
  const due = invoices.filter((i) => i.outstandingPaise > 0 && i.status !== "void");

  return (
    <div className="space-y-8">
      <div>
        <a href="/api/report-card" className="inline-block rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70">Download my report card (PDF)</a>
      </div>
      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-[0.14em] text-ink-500">My exams</h2>
        <div className="divide-y divide-ink-900/5 rounded-2xl glass">
          {exams.length === 0 && <p className="p-4 text-sm text-ink-500">No exams right now.</p>}
          {exams.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-4 p-4">
              <div>
                <div className="font-medium">{e.title}</div>
                <div className="text-xs text-ink-500">{e.durationMinutes} minutes</div>
              </div>
              <div className="flex items-center gap-3 text-sm">
                {e.score !== null && <span className="font-medium">{e.score} marks</span>}
                <span className={`rounded-full px-2 py-0.5 text-xs ${badge[e.state] ?? badge.upcoming}`}>
                  {e.state.replace("_", " ")}
                </span>
                {(e.state === "open" || e.state === "in_progress") && (
                  <Link
                    href={`/exam/${e.id}`}
                    className="rounded-xl bg-ink-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-ink-800"
                  >
                    {e.state === "open" ? "Start" : "Resume"}
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-[0.14em] text-ink-500">Fees due</h2>
        <div className="divide-y divide-ink-900/5 rounded-2xl glass">
          {due.length === 0 && <p className="p-4 text-sm text-ink-500">Nothing due. 🎉</p>}
          {due.map((i) => (
            <div key={i.id} className="flex items-center justify-between p-4 text-sm">
              <span>{i.dueOn ? `Due ${i.dueOn}` : "No due date"}</span>
              <span className="font-medium">{inr(i.outstandingPaise)} outstanding</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
