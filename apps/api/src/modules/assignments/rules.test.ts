import { describe, it, expect } from "vitest";
import { assignmentState, submissionDecision, validateScore } from "./rules";

const due = 1_000_000;

describe("submissionDecision", () => {
  it("accepts on time, and flags late work where it's allowed", () => {
    expect(submissionDecision({ nowMs: due - 1, dueMs: due, allowLate: false, graded: false })).toEqual({ ok: true, late: false });
    expect(submissionDecision({ nowMs: due, dueMs: due, allowLate: false, graded: false })).toEqual({ ok: true, late: false });
    expect(submissionDecision({ nowMs: due + 1, dueMs: due, allowLate: true, graded: false })).toEqual({ ok: true, late: true });
  });
  it("refuses late work where it isn't allowed", () => {
    expect(submissionDecision({ nowMs: due + 1, dueMs: due, allowLate: false, graded: false })).toEqual({ ok: false, reason: "closed" });
  });
  it("freezes a graded submission, whatever the deadline", () => {
    expect(submissionDecision({ nowMs: due - 1, dueMs: due, allowLate: true, graded: true })).toEqual({ ok: false, reason: "graded" });
  });
});

describe("validateScore", () => {
  it("accepts 0 to the maximum and rounds to 2 decimals", () => {
    expect(validateScore(0, 50)).toBe(0);
    expect(validateScore(50, 50)).toBe(50);
    expect(validateScore(42.456, 50)).toBe(42.46);
  });
  it("rejects negatives, too-high scores and non-numbers", () => {
    expect(validateScore(-1, 50)).toBeNull();
    expect(validateScore(50.01, 50)).toBeNull();
    expect(validateScore(NaN, 50)).toBeNull();
    expect(validateScore(Infinity, 50)).toBeNull();
  });
});

describe("assignmentState", () => {
  it("reports each state", () => {
    expect(assignmentState({ nowMs: 1, dueMs: due, hasSubmission: false, graded: false })).toBe("open");
    expect(assignmentState({ nowMs: due + 1, dueMs: due, hasSubmission: false, graded: false })).toBe("overdue");
    expect(assignmentState({ nowMs: due + 1, dueMs: due, hasSubmission: true, graded: false })).toBe("submitted");
    expect(assignmentState({ nowMs: 1, dueMs: due, hasSubmission: true, graded: true })).toBe("graded");
  });
});
