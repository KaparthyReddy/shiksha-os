import { describe, it, expect } from "vitest";
import { addDays, classEmail, dateInZone, daysUntil, feeEmail } from "./reminders-calc";

describe("reminder helpers", () => {
  it("adds and counts days", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysUntil("2026-12-08", "2026-12-06")).toBe(2);
    expect(daysUntil("2026-12-04", "2026-12-06")).toBe(-2);
    expect(daysUntil("2026-12-06", "2026-12-06")).toBe(0);
  });
  it("finds the date in the institute's timezone", () => {
    const d = new Date("2026-12-06T20:00:00Z");
    expect(dateInZone(d, "UTC")).toBe("2026-12-06");
    expect(dateInZone(d, "Asia/Kolkata")).toBe("2026-12-07");
  });
  it("words a fee reminder by how late it is", () => {
    const base = { orgName: "Demo Academy", studentName: "Asha", amount: "Rs. 1,500.00", dueOn: "2026-12-06", today: "2026-12-06" };
    expect(feeEmail(base).subject).toBe("Fee due today: Rs. 1,500.00");
    expect(feeEmail({ ...base, today: "2026-12-04" }).subject).toBe("Fee reminder: Rs. 1,500.00 due on 2026-12-06");
    expect(feeEmail({ ...base, today: "2026-12-09" }).subject).toBe("Fee overdue: Rs. 1,500.00 was due on 2026-12-06");
    expect(feeEmail({ ...base, today: "2026-12-09" }).text).toContain("was due on 2026-12-06");
  });
  it("words a class reminder", () => {
    const m = classEmail({ orgName: "Demo Academy", studentName: "Asha", title: "Mechanics", batchName: "NEET", when: "Mon, 07 Dec, 10:00 am", url: "http://x/student/live" });
    expect(m.subject).toBe("Class starts soon: Mechanics");
    expect(m.text).toContain("http://x/student/live");
  });
});
