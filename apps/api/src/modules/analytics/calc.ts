export const ATTENTION_ATTENDANCE = 75;
export const ATTENTION_EXAM = 40;

/** The last n months ending at "YYYY-MM", oldest first. */
export function lastMonths(current: string, n: number): string[] {
  const [y, m] = current.split("-").map(Number) as [number, number];
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const idx = y * 12 + (m - 1) - i;
    out.push(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`);
  }
  return out;
}

/** A student needs attention when attendance or exam average is below its threshold. Missing data doesn't count against them. */
export function needsAttention(attendance: number | null, exam: number | null): boolean {
  return (attendance !== null && attendance < ATTENTION_ATTENDANCE) || (exam !== null && exam < ATTENTION_EXAM);
}

/** Late counts as attended; excused days are left out. */
export function percent(attended: number, counted: number): number | null {
  return counted > 0 ? Math.round((attended / counted) * 1000) / 10 : null;
}
