export const LEAD_STATUSES = ["new", "contacted", "visit", "applied", "admitted", "rejected", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
/** Enquiries still being worked on: these are the ones that appear in follow-ups and merit lists. */
export const OPEN_STATUSES: LeadStatus[] = ["new", "contacted", "visit", "applied"];

/** Why a manual status change is refused, or null when it is fine. Admission itself only happens through "convert". */
export function statusChangeProblem(from: LeadStatus, to: LeadStatus): string | null {
  if (from === to) return null;
  if (from === "admitted") return "This student has already been admitted, so the enquiry can't change status.";
  if (to === "admitted") return 'Use "Admit" to turn an enquiry into a student. It creates the account and the admission number.';
  return null;
}

/** Digits with an optional leading +, 8 to 15 digits long. Spaces, dashes and brackets are removed. Null if it isn't a phone number. */
export function normalizePhone(raw: string): string | null {
  const t = raw.trim();
  if (!/^[0-9+\-()\s.]+$/.test(t)) return null;
  const digits = t.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return (t.startsWith("+") ? "+" : "") + digits;
}

export const admissionNumber = (year: string | number, seq: number) => `ADM-${year}-${String(seq).padStart(4, "0")}`;

/** Highest score first. Ties share a rank and the next rank skips (90, 90, 70 gives 1, 1, 3). */
export function meritRanks<T extends { score: number }>(items: T[]): (T & { rank: number })[] {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  return sorted.map((x) => ({ ...x, rank: 1 + sorted.filter((y) => y.score > x.score).length }));
}

export const conversionRate = (admitted: number, total: number): number | null =>
  total > 0 ? Math.round((admitted / total) * 1000) / 10 : null;
