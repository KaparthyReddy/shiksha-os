const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Remind about invoices due within this many days (or already overdue). */
export const REMIND_WITHIN_DAYS = 3;
/** ...at most once in this many days. */
export const REMIND_EVERY_DAYS = 3;
/** Remind about a class when it starts within this many minutes. */
export const CLASS_REMIND_MINUTES = 15;

export function addDays(date: string, days: number): string {
  return new Date(at(date) + days * DAY).toISOString().slice(0, 10);
}

export function daysUntil(dueOn: string, today: string): number {
  return Math.round((at(dueOn) - at(today)) / DAY);
}

export function dateInZone(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function formatWhen(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: tz,
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function feeEmail(i: { orgName: string; studentName: string; amount: string; dueOn: string; today: string }) {
  const days = daysUntil(i.dueOn, i.today);
  const subject =
    days < 0 ? `Fee overdue: ${i.amount} was due on ${i.dueOn}`
    : days === 0 ? `Fee due today: ${i.amount}`
    : `Fee reminder: ${i.amount} due on ${i.dueOn}`;
  const when = days < 0 ? `was due on ${i.dueOn}` : days === 0 ? "is due today" : `is due on ${i.dueOn}`;
  const text = [
    `Hi ${i.studentName},`,
    "",
    `A payment of ${i.amount} ${when}.`,
    "If you've already paid, thank you, and please ignore this reminder.",
    "",
    i.orgName,
  ].join("\n");
  return { subject, text };
}

export function classEmail(i: { orgName: string; studentName: string; title: string; batchName: string; when: string; url: string }) {
  return {
    subject: `Class starts soon: ${i.title}`,
    text: [
      `Hi ${i.studentName},`,
      "",
      `Your live class "${i.title}" (${i.batchName}) starts at ${i.when}.`,
      `Join from here once your teacher has started it: ${i.url}`,
      "",
      i.orgName,
    ].join("\n"),
  };
}
