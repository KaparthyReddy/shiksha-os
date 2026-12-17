import Link from "next/link";
import { notFound } from "next/navigation";
import Bar from "@/components/Bar";
import Stat from "@/components/Stat";
import { Card } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import type { ReportCardData } from "@/lib/types";

const pct = (score: number, max: number) => (max > 0 ? Math.round((score / max) * 1000) / 10 : 0);

export default async function StudentAnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let card: ReportCardData;
  try {
    card = await api<ReportCardData>(`/students/${id}/report-card`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const totalScore = card.exams.reduce((s, e) => s + e.score, 0);
  const totalMax = card.exams.reduce((s, e) => s + e.maxScore, 0);
  const a = card.attendance;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/staff/analytics" className="text-sm text-ink-500 hover:underline">
          ← Analytics
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">{card.studentName}</h1>
        <p className="text-sm text-ink-500">
          {card.rollNo} · {card.batches.join(", ") || "No batch"}
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Exams taken" value={String(card.exams.length)} />
        <Stat label="Exam average" value={card.exams.length ? `${pct(totalScore, totalMax)}%` : "—"} />
        <Stat label="Attendance" value={a.percentage === null ? "—" : `${a.percentage}%`} />
        <Stat label="Days absent" value={String(a.absent)} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Exams, oldest first">
          <div className="space-y-3">
            {card.exams.length === 0 && <p className="text-sm text-ink-500">No released exam results yet.</p>}
            {card.exams.map((e) => {
              const p = pct(e.score, e.maxScore);
              return (
                <Bar
                  key={`${e.title}-${e.date}`}
                  label={`${e.title}${e.date ? ` · ${fmtDateTime(e.date)}` : ""}`}
                  value={p}
                  text={`${e.score} / ${e.maxScore} (${p}%)${e.rank ? ` · rank ${e.rank} of ${e.attempted}` : ""}`}
                  tone={p < 40 ? "red" : p < 60 ? "amber" : "green"}
                />
              );
            })}
          </div>
        </Card>
        <Card title="Subjects">
          <div className="space-y-3">
            {card.subjects.length === 0 && <p className="text-sm text-ink-500">Subject marks appear once results are released.</p>}
            {card.subjects.map((s) => {
              const p = pct(s.score, s.maxScore);
              return <Bar key={s.subject} label={s.subject} value={p} text={`${s.score} / ${s.maxScore} (${p}%)`} tone={p < 40 ? "red" : p < 60 ? "amber" : "green"} />;
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
