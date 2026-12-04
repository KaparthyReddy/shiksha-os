export type SubmitDecision = { ok: true; late: boolean } | { ok: false; reason: "graded" | "closed" };

/** A graded submission is final. After the deadline only assignments that allow late work accept it, flagged late. */
export function submissionDecision(i: { nowMs: number; dueMs: number; allowLate: boolean; graded: boolean }): SubmitDecision {
  if (i.graded) return { ok: false, reason: "graded" };
  const late = i.nowMs > i.dueMs;
  if (late && !i.allowLate) return { ok: false, reason: "closed" };
  return { ok: true, late };
}

/** The score rounded to 2 decimals, or null when it's not a number between 0 and the maximum. */
export function validateScore(score: number, max: number): number | null {
  if (!Number.isFinite(score) || score < 0 || score > max) return null;
  return Math.round(score * 100) / 100;
}

export type AssignmentState = "graded" | "submitted" | "overdue" | "open";

export function assignmentState(i: { nowMs: number; dueMs: number; hasSubmission: boolean; graded: boolean }): AssignmentState {
  if (i.graded) return "graded";
  if (i.hasSubmission) return "submitted";
  return i.nowMs > i.dueMs ? "overdue" : "open";
}
