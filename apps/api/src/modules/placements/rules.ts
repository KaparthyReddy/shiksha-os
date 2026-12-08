export type AppStatus = "applied" | "shortlisted" | "offered" | "placed" | "rejected";

export interface Criteria {
  minPercentage: number | null;
  minAttendance: number | null;
  /** Empty means every batch. */
  batchIds: string[];
}
export interface Profile {
  percentage: number | null;
  attendance: number | null;
  batchIds: string[];
}

const fmt = (n: number) => `${Math.round(n * 10) / 10}%`;

/** Reasons are worded neutrally, since both students and staff read them. */
export function checkEligibility(c: Criteria, p: Profile): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (c.batchIds.length > 0 && !p.batchIds.some((b) => c.batchIds.includes(b))) {
    reasons.push("This drive is open only to certain batches.");
  }
  if (c.minPercentage !== null) {
    if (p.percentage === null) {
      reasons.push(`The minimum exam average is ${fmt(c.minPercentage)}, but no exam results have been released yet.`);
    } else if (p.percentage < c.minPercentage) {
      reasons.push(`Exam average ${fmt(p.percentage)} is below the minimum ${fmt(c.minPercentage)}.`);
    }
  }
  if (c.minAttendance !== null) {
    if (p.attendance === null) {
      reasons.push(`The minimum attendance is ${fmt(c.minAttendance)}, but none has been recorded yet.`);
    } else if (p.attendance < c.minAttendance) {
      reasons.push(`Attendance ${fmt(p.attendance)} is below the minimum ${fmt(c.minAttendance)}.`);
    }
  }
  return { eligible: reasons.length === 0, reasons };
}

/** A drive takes applications until its deadline, unless someone closed it earlier. */
export function driveOpen(i: { closedAt: Date | null; deadlineMs: number; nowMs: number }): boolean {
  return !i.closedAt && i.nowMs <= i.deadlineMs;
}

const NEXT: Record<AppStatus, AppStatus[]> = {
  applied: ["shortlisted", "rejected"],
  shortlisted: ["offered", "rejected"],
  offered: ["placed", "rejected"],
  placed: [],
  rejected: [],
};
export const canMove = (from: AppStatus, to: AppStatus) => NEXT[from].includes(to);

/** Total score over total marks across exams, as a percentage with one decimal. Null with no results. */
export function overallPercentage(exams: { score: number; maxScore: number }[]): number | null {
  const max = exams.reduce((s, e) => s + e.maxScore, 0);
  if (max <= 0) return null;
  const score = exams.reduce((s, e) => s + e.score, 0);
  return Math.round((score / max) * 1000) / 10;
}
