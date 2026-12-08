import { describe, it, expect } from "vitest";
import { canMove, checkEligibility, driveOpen, overallPercentage } from "./rules";

const B1 = "b1";
const none = { minPercentage: null, minAttendance: null, batchIds: [] as string[] };
const profile = { percentage: 70, attendance: 80, batchIds: [B1] };

describe("checkEligibility", () => {
  it("accepts anyone when there are no rules", () => {
    expect(checkEligibility(none, { percentage: null, attendance: null, batchIds: [] })).toEqual({ eligible: true, reasons: [] });
  });
  it("accepts a student who meets every rule, including the exact minimum", () => {
    expect(checkEligibility({ minPercentage: 70, minAttendance: 80, batchIds: [B1] }, profile).eligible).toBe(true);
  });
  it("explains a percentage and an attendance shortfall", () => {
    const r = checkEligibility({ ...none, minPercentage: 75, minAttendance: 90 }, profile);
    expect(r.eligible).toBe(false);
    expect(r.reasons).toHaveLength(2);
    expect(r.reasons[0]).toContain("70% is below the minimum 75%");
    expect(r.reasons[1]).toContain("80% is below the minimum 90%");
  });
  it("treats missing data as a failure with its own explanation", () => {
    const r = checkEligibility({ ...none, minPercentage: 60, minAttendance: 75 }, { percentage: null, attendance: null, batchIds: [] });
    expect(r.reasons[0]).toContain("no exam results");
    expect(r.reasons[1]).toContain("none has been recorded");
  });
  it("only checks a rule that is set", () => {
    expect(checkEligibility({ ...none, minAttendance: 50 }, { percentage: null, attendance: 60, batchIds: [] }).eligible).toBe(true);
  });
  it("restricts by batch", () => {
    expect(checkEligibility({ ...none, batchIds: ["other"] }, profile).reasons[0]).toContain("certain batches");
    expect(checkEligibility({ ...none, batchIds: ["other", B1] }, profile).eligible).toBe(true);
  });
});

describe("driveOpen", () => {
  const d = { closedAt: null, deadlineMs: 1000, nowMs: 999 };
  it("is open until the deadline, inclusive", () => {
    expect(driveOpen(d)).toBe(true);
    expect(driveOpen({ ...d, nowMs: 1000 })).toBe(true);
    expect(driveOpen({ ...d, nowMs: 1001 })).toBe(false);
  });
  it("is shut once closed by hand", () => {
    expect(driveOpen({ ...d, closedAt: new Date() })).toBe(false);
  });
});

describe("canMove", () => {
  it("allows the forward steps and a rejection at any live stage", () => {
    expect(canMove("applied", "shortlisted")).toBe(true);
    expect(canMove("shortlisted", "offered")).toBe(true);
    expect(canMove("offered", "placed")).toBe(true);
    expect(canMove("applied", "rejected")).toBe(true);
    expect(canMove("offered", "rejected")).toBe(true);
  });
  it("refuses skipping, going back, and moving a finished application", () => {
    expect(canMove("applied", "offered")).toBe(false);
    expect(canMove("shortlisted", "applied")).toBe(false);
    expect(canMove("placed", "rejected")).toBe(false);
    expect(canMove("rejected", "applied")).toBe(false);
  });
});

describe("overallPercentage", () => {
  it("adds scores and marks across exams, negatives included", () => {
    expect(overallPercentage([{ score: 18, maxScore: 20 }, { score: -2, maxScore: 20 }])).toBe(40);
    expect(overallPercentage([{ score: -1, maxScore: 4 }])).toBe(-25);
  });
  it("is null when there is nothing to measure", () => {
    expect(overallPercentage([])).toBeNull();
    expect(overallPercentage([{ score: 0, maxScore: 0 }])).toBeNull();
  });
});
