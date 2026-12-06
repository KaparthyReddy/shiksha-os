import { describe, it, expect } from "vitest";
import { addDays, canIssue, fineFor, overdueDays } from "./rules";

describe("library dates and fines", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-11-20", 14)).toBe("2026-12-04");
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
    expect(addDays("2028-02-20", 10)).toBe("2028-03-01");
  });
  it("counts overdue days, never negative", () => {
    expect(overdueDays("2026-12-01", "2026-12-01")).toBe(0);
    expect(overdueDays("2026-12-01", "2026-12-06")).toBe(5);
    expect(overdueDays("2026-12-10", "2026-12-06")).toBe(0);
  });
  it("prices a fine per day", () => {
    expect(fineFor(5)).toBe(1000);
    expect(fineFor(0)).toBe(0);
    expect(fineFor(-3)).toBe(0);
  });
});

describe("canIssue", () => {
  const ok = { available: 1, openLoans: 0, hasOverdue: false, alreadyHasThisBook: false };
  it("allows a normal loan", () => {
    expect(canIssue(ok)).toEqual({ ok: true });
  });
  it("refuses in a fixed order: duplicate, stock, overdue, limit", () => {
    expect(canIssue({ ...ok, alreadyHasThisBook: true, available: 0 })).toEqual({ ok: false, reason: "already_has" });
    expect(canIssue({ ...ok, available: 0, hasOverdue: true })).toEqual({ ok: false, reason: "no_copies" });
    expect(canIssue({ ...ok, hasOverdue: true, openLoans: 3 })).toEqual({ ok: false, reason: "overdue" });
    expect(canIssue({ ...ok, openLoans: 3 })).toEqual({ ok: false, reason: "limit" });
  });
  it("lets a student take their last allowed book", () => {
    expect(canIssue({ ...ok, openLoans: 2 })).toEqual({ ok: true });
    expect(canIssue({ ...ok, openLoans: 4, maxLoans: 5 })).toEqual({ ok: true });
  });
});
