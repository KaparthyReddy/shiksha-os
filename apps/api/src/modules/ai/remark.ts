export interface CardLike {
  studentName: string;
  exams: { title: string; score: number; maxScore: number; rank: number | null; attempted: number }[];
  subjects: { subject: string; score: number; maxScore: number }[];
  attendance: { percentage: number | null; absent: number };
}

const pct = (s: number, m: number) => (m > 0 ? Math.round((s / m) * 1000) / 10 : null);
const tidy = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 80);

/**
 * The facts a remark may be based on, as plain lines. Null when there is nothing to base one on,
 * so the caller can refuse instead of letting the model invent something.
 */
export function remarkFacts(c: CardLike): string | null {
  if (c.exams.length === 0 && c.attendance.percentage === null) return null;

  const first = tidy(c.studentName).split(" ")[0] || "The student";
  const lines = [`First name: ${first}`];

  if (c.exams.length > 0) {
    const score = c.exams.reduce((s, e) => s + e.score, 0);
    const max = c.exams.reduce((s, e) => s + e.maxScore, 0);
    lines.push(`Exams taken: ${c.exams.length}. Overall: ${pct(score, max) ?? 0}% of the total marks.`);
    for (const e of c.exams.slice(-6)) {
      const p = pct(e.score, e.maxScore);
      lines.push(`- ${tidy(e.title)}: ${p === null ? "n/a" : `${p}%`}${e.rank ? `, rank ${e.rank} of ${e.attempted}` : ""}`);
    }
  }

  const subs = c.subjects
    .map((s) => ({ name: tidy(s.subject), p: pct(s.score, s.maxScore) }))
    .filter((s): s is { name: string; p: number } => s.p !== null)
    .slice(0, 8);
  for (const s of subs) lines.push(`- Subject ${s.name}: ${s.p}%`);
  if (subs.length >= 2) {
    const sorted = [...subs].sort((a, b) => b.p - a.p);
    const top = sorted[0]!;
    const bottom = sorted[sorted.length - 1]!;
    if (top.p !== bottom.p) lines.push(`Strongest subject: ${top.name}. Weakest subject: ${bottom.name}.`);
  }

  if (c.attendance.percentage !== null) {
    lines.push(`Attendance: ${c.attendance.percentage}% (${c.attendance.absent} days absent).`);
  }
  return lines.join("\n");
}
