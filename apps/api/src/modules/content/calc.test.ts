import { describe, it, expect } from "vitest";
import { computeProgress } from "./calc";

describe("computeProgress", () => {
  it("starts from nothing", () => {
    expect(computeProgress(null, { positionSeconds: 30, durationSeconds: 100 })).toEqual({
      positionSeconds: 30, durationSeconds: 100, percent: 30, completed: false,
    });
  });
  it("never moves the percentage backwards, but remembers where you are", () => {
    const prev = { percent: 60, completed: false, durationSeconds: 100 };
    expect(computeProgress(prev, { positionSeconds: 10, durationSeconds: 100 })).toMatchObject({ positionSeconds: 10, percent: 60 });
  });
  it("completes at 90% and stays complete", () => {
    expect(computeProgress(null, { positionSeconds: 89, durationSeconds: 100 }).completed).toBe(false);
    expect(computeProgress(null, { positionSeconds: 90, durationSeconds: 100 }).completed).toBe(true);
    const done = { percent: 95, completed: true, durationSeconds: 100 };
    expect(computeProgress(done, { positionSeconds: 1, durationSeconds: 100 })).toMatchObject({ completed: true, percent: 95 });
  });
  it("supports marking things done explicitly (documents and links)", () => {
    expect(computeProgress(null, { positionSeconds: 0, durationSeconds: 0, completed: true })).toEqual({
      positionSeconds: 0, durationSeconds: 0, percent: 100, completed: true,
    });
  });
  it("clamps a position past the end, and reuses the stored duration", () => {
    expect(computeProgress(null, { positionSeconds: 500, durationSeconds: 100 })).toMatchObject({ positionSeconds: 100, percent: 100 });
    const prev = { percent: 20, completed: false, durationSeconds: 200 };
    expect(computeProgress(prev, { positionSeconds: 100, durationSeconds: 0 })).toMatchObject({ durationSeconds: 200, percent: 50 });
  });
  it("copes with no duration at all", () => {
    expect(computeProgress(null, { positionSeconds: 12, durationSeconds: 0 })).toMatchObject({ percent: 0, completed: false });
  });
});
