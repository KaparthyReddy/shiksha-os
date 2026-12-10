import { describe, it, expect } from "vitest";
import { clampRemark, cleanAnswer, parseDrafts, shuffleDraft } from "./parse";

const good = {
  question: "Which law states that F = ma?",
  options: ["Newton's first law", "Newton's second law", "Newton's third law", "The law of gravitation"],
  correct_index: 1,
  explanation: "F = ma is the second law.",
};

describe("parseDrafts", () => {
  it("reads a normal reply", () => {
    const r = parseDrafts(JSON.stringify({ questions: [good] }));
    expect(r.dropped).toBe(0);
    expect(r.drafts).toEqual([
      { body: good.question, options: good.options, correctIndex: 1, explanation: "F = ma is the second law." },
    ]);
  });
  it("copes with chatter and a code fence around the JSON", () => {
    const raw = "Sure, here you go:\n```json\n" + JSON.stringify({ questions: [good] }) + "\n```\nHope that helps!";
    expect(parseDrafts(raw).drafts).toHaveLength(1);
  });
  it("accepts a bare array, and a letter or the answer text as the correct answer", () => {
    const withLetter = { question: good.question, options: good.options, answer: "C" };
    const withText = { question: "Another question about forces?", options: good.options, answer: "newton's second law" };
    const r = parseDrafts(JSON.stringify([withLetter, withText]));
    expect(r.drafts.map((d) => d.correctIndex)).toEqual([2, 1]);
  });
  it("strips A) B) labels from options", () => {
    const labelled = { ...good, options: ["A) one thing", "B) two things", "C) three things", "D) four things"] };
    expect(parseDrafts(JSON.stringify([labelled])).drafts[0]!.options).toEqual(["one thing", "two things", "three things", "four things"]);
  });
  it("drops malformed, duplicate and positional questions and counts them", () => {
    const items = [
      good,
      { ...good, options: ["a", "b", "c"] },
      { ...good },
      { ...good, question: "A different question about energy?", correct_index: 4 },
      { ...good, question: "A question with repeated options?", options: ["x", "X", "y", "z"] },
      { ...good, question: "A question with a positional option?", options: ["p", "q", "r", "All of the above"] },
      { ...good, question: "" },
    ];
    const r = parseDrafts(JSON.stringify(items));
    expect(r.drafts).toHaveLength(1);
    expect(r.dropped).toBe(6);
  });
  it("returns nothing for garbage", () => {
    expect(parseDrafts("I can't help with that.")).toEqual({ drafts: [], dropped: 0 });
    expect(parseDrafts("")).toEqual({ drafts: [], dropped: 0 });
  });
  it("stops at the maximum", () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ ...good, question: `Question number ${i} about motion?` }));
    expect(parseDrafts(JSON.stringify(many), 3).drafts).toHaveLength(3);
  });
});

describe("shuffleDraft", () => {
  const d = parseDrafts(JSON.stringify([good])).drafts[0]!;
  it("keeps the same correct option and the same set of options", () => {
    for (const seed of [1, 2, 3, 4, 5, 99, 12345]) {
      const s = shuffleDraft(d, seed);
      expect(s.options[s.correctIndex]).toBe(d.options[d.correctIndex]);
      expect([...s.options].sort()).toEqual([...d.options].sort());
    }
  });
  it("is repeatable for a seed and moves things around for some seeds", () => {
    expect(shuffleDraft(d, 7)).toEqual(shuffleDraft(d, 7));
    const positions = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => shuffleDraft(d, s).correctIndex));
    expect(positions.size).toBeGreaterThan(1);
  });
});

describe("clampRemark", () => {
  it("removes quotes, markdown and line breaks", () => {
    expect(clampRemark('"**Great** work.\n\nKeep going."')).toBe("Great work. Keep going.");
  });
  it("leaves short text alone", () => {
    expect(clampRemark("Solid progress this term.")).toBe("Solid progress this term.");
  });
  it("cuts long text at a sentence end", () => {
    const long = "This sentence is a bit long. ".repeat(30);
    const r = clampRemark(long);
    expect(r.length).toBeLessThanOrEqual(300);
    expect(r.endsWith(".")).toBe(true);
  });
  it("never exceeds the limit, even with no spaces", () => {
    expect(clampRemark("x".repeat(500)).length).toBeLessThanOrEqual(300);
    expect(clampRemark("word ".repeat(200)).length).toBeLessThanOrEqual(300);
  });
});

describe("cleanAnswer", () => {
  it("drops markdown bold and headings", () => {
    expect(cleanAnswer("## Step 1\n**Add** the numbers.")).toBe("Step 1\nAdd the numbers.");
  });
});
