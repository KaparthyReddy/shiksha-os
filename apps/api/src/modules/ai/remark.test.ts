import { describe, it, expect } from "vitest";
import { remarkFacts } from "./remark";

const card = {
  studentName: "Asha Rao",
  exams: [
    { title: "Mock 1", score: 18, maxScore: 20, rank: 1, attempted: 5 },
    { title: "Mock 2", score: 10, maxScore: 20, rank: 3, attempted: 5 },
  ],
  subjects: [
    { subject: "Physics", score: 18, maxScore: 20 },
    { subject: "Chemistry", score: 10, maxScore: 20 },
  ],
  attendance: { percentage: 92.5, absent: 1 },
};

describe("remarkFacts", () => {
  it("states the facts and nothing else", () => {
    const f = remarkFacts(card)!;
    expect(f).toContain("First name: Asha");
    expect(f).not.toContain("Rao");
    expect(f).toContain("Overall: 70%");
    expect(f).toContain("Mock 1: 90%, rank 1 of 5");
    expect(f).toContain("Strongest subject: Physics. Weakest subject: Chemistry.");
    expect(f).toContain("Attendance: 92.5% (1 days absent).");
  });
  it("returns null when there is nothing to base a remark on", () => {
    expect(remarkFacts({ ...card, exams: [], subjects: [], attendance: { percentage: null, absent: 0 } })).toBeNull();
  });
  it("works with attendance only, or exams only", () => {
    expect(remarkFacts({ ...card, exams: [], subjects: [] })).toContain("Attendance");
    expect(remarkFacts({ ...card, attendance: { percentage: null, absent: 0 } })).not.toContain("Attendance");
  });
  it("keeps only the latest six exams and strips line breaks from titles", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ title: `Test\nnumber ${i + 1}`, score: 5, maxScore: 10, rank: null, attempted: 0 }));
    const f = remarkFacts({ ...card, exams: many })!;
    expect(f.split("\n").filter((l) => l.startsWith("- Test"))).toHaveLength(6);
    expect(f).toContain("Test number 9");
    expect(f).not.toContain("Test number 3:");
  });
  it("skips the strongest-and-weakest line when subjects tie", () => {
    const tied = { ...card, subjects: [{ subject: "A", score: 5, maxScore: 10 }, { subject: "B", score: 5, maxScore: 10 }] };
    expect(remarkFacts(tied)).not.toContain("Strongest");
  });
});
