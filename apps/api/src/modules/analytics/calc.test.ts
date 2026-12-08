import { describe, it, expect } from "vitest";
import { lastMonths, needsAttention, percent } from "./calc";

describe("analytics helpers", () => {
  it("lists months across a year boundary, oldest first", () => {
    expect(lastMonths("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(lastMonths("2026-12", 1)).toEqual(["2026-12"]);
    expect(lastMonths("2026-11", 12)).toHaveLength(12);
    expect(lastMonths("2026-11", 12)[0]).toBe("2025-12");
  });
  it("flags students under either threshold, but not for missing data", () => {
    expect(needsAttention(74.9, 90)).toBe(true);
    expect(needsAttention(75, 40)).toBe(false);
    expect(needsAttention(90, 39.9)).toBe(true);
    expect(needsAttention(null, null)).toBe(false);
    expect(needsAttention(null, 10)).toBe(true);
  });
  it("computes attendance with one decimal, or null when nothing was counted", () => {
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(0, 4)).toBe(0);
    expect(percent(0, 0)).toBeNull();
  });
});
