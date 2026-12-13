import { describe, it, expect } from "vitest";
import { GateFull, createGate } from "./gate";

describe("createGate", () => {
  it("runs up to the limit at once and queues the rest", async () => {
    const gate = createGate(2, 4);
    let active = 0;
    let peak = 0;
    const task = async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 20));
      active--;
      return "ok";
    };
    const results = await Promise.all([1, 2, 3, 4].map(() => gate.run(task)));
    expect(results).toEqual(["ok", "ok", "ok", "ok"]);
    expect(peak).toBe(2);
  });

  it("refuses work once the queue is full", async () => {
    const gate = createGate(1, 1);
    const slow = () => new Promise<string>((r) => setTimeout(() => r("done"), 30));
    const a = gate.run(slow);
    const b = gate.run(slow);
    await expect(gate.run(slow)).rejects.toBeInstanceOf(GateFull);
    expect(await a).toBe("done");
    expect(await b).toBe("done");
  });

  it("keeps working after a task throws", async () => {
    const gate = createGate(1, 1);
    await expect(gate.run(async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(await gate.run(async () => "fine")).toBe("fine");
  });
});
