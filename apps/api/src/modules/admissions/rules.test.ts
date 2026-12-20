import { describe, it, expect } from "vitest";
import { admissionNumber, conversionRate, meritRanks, normalizePhone, statusChangeProblem } from "./rules";

describe("normalizePhone", () => {
  it("cleans separators and keeps a leading plus", () => {
    expect(normalizePhone("98765 43210")).toBe("9876543210");
    expect(normalizePhone("+91 (98765) 43-210")).toBe("+919876543210");
    expect(normalizePhone("  080-2345.6789 ")).toBe("08023456789");
  });
  it("refuses letters and the wrong length", () => {
    for (const bad of ["abc123", "12345", "98765abc10", "", "1".repeat(16), "++9198765432"]) {
      expect(normalizePhone(bad)).toBeNull();
    }
  });
});

describe("statusChangeProblem", () => {
  it("lets open and closed enquiries move around, including reopening", () => {
    expect(statusChangeProblem("new", "contacted")).toBeNull();
    expect(statusChangeProblem("lost", "contacted")).toBeNull();
    expect(statusChangeProblem("rejected", "applied")).toBeNull();
    expect(statusChangeProblem("applied", "applied")).toBeNull();
  });
  it("only allows admission through the admit action, and freezes admitted enquiries", () => {
    expect(statusChangeProblem("applied", "admitted")).toContain("Admit");
    expect(statusChangeProblem("admitted", "lost")).toContain("already been admitted");
    expect(statusChangeProblem("admitted", "admitted")).toBeNull();
  });
});

describe("admissionNumber", () => {
  it("pads the sequence to four digits and grows past it", () => {
    expect(admissionNumber(2026, 1)).toBe("ADM-2026-0001");
    expect(admissionNumber("2027", 42)).toBe("ADM-2027-0042");
    expect(admissionNumber(2026, 12345)).toBe("ADM-2026-12345");
  });
});

describe("meritRanks", () => {
  it("ranks highest first, with ties sharing a position", () => {
    const r = meritRanks([{ id: "a", score: 70 }, { id: "b", score: 90 }, { id: "c", score: 90 }, { id: "d", score: 50 }]);
    expect(r.map((x) => [x.id, x.rank])).toEqual([["b", 1], ["c", 1], ["a", 3], ["d", 4]]);
  });
  it("copes with nothing, and with negative scores", () => {
    expect(meritRanks([])).toEqual([]);
    expect(meritRanks([{ score: -5 }, { score: 0 }]).map((x) => x.rank)).toEqual([1, 2]);
  });
});

describe("conversionRate", () => {
  it("rounds to one decimal and handles an empty funnel", () => {
    expect(conversionRate(1, 3)).toBe(33.3);
    expect(conversionRate(0, 5)).toBe(0);
    expect(conversionRate(0, 0)).toBeNull();
  });
});
