export const LOAN_DAYS = 14;
export const FINE_PER_DAY_PAISE = 200;
export const MAX_LOANS = 3;

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Adds days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  return new Date(at(date) + days * DAY).toISOString().slice(0, 10);
}

/** Whole days past the due date on a given day, never negative. */
export function overdueDays(dueOn: string, onDate: string): number {
  return Math.max(0, Math.round((at(onDate) - at(dueOn)) / DAY));
}

export const fineFor = (days: number, perDay = FINE_PER_DAY_PAISE) => Math.max(0, days) * perDay;

export type IssueReason = "already_has" | "no_copies" | "overdue" | "limit";
export type IssueDecision = { ok: true } | { ok: false; reason: IssueReason };

export function canIssue(i: {
  available: number;
  openLoans: number;
  hasOverdue: boolean;
  alreadyHasThisBook: boolean;
  maxLoans?: number;
}): IssueDecision {
  if (i.alreadyHasThisBook) return { ok: false, reason: "already_has" };
  if (i.available <= 0) return { ok: false, reason: "no_copies" };
  if (i.hasOverdue) return { ok: false, reason: "overdue" };
  if (i.openLoans >= (i.maxLoans ?? MAX_LOANS)) return { ok: false, reason: "limit" };
  return { ok: true };
}

export const ISSUE_MESSAGES: Record<IssueReason, string> = {
  already_has: "This student already has a copy of this book.",
  no_copies: "No copies are available right now.",
  overdue: "This student has an overdue book. Return it first.",
  limit: `This student already has ${MAX_LOANS} books out.`,
};
