import { describe, it, expect } from "vitest";
import { resolveModel } from "./models";

const installed = ["llama3.2:3b", "qwen2.5:7b-instruct", "nomic-embed-text:latest"];

describe("resolveModel", () => {
  it("matches an exact name", () => {
    expect(resolveModel("llama3.2:3b", installed)).toBe("llama3.2:3b");
  });
  it("lets a short name find its only installed tag", () => {
    expect(resolveModel("llama3.2", installed)).toBe("llama3.2:3b");
    expect(resolveModel("nomic-embed-text", installed)).toBe("nomic-embed-text:latest");
  });
  it("prefers :latest when it exists", () => {
    expect(resolveModel("llama3.2", ["llama3.2:3b", "llama3.2:latest"])).toBe("llama3.2:latest");
  });
  it("returns null for a missing model, including a missing tag", () => {
    expect(resolveModel("mistral", installed)).toBeNull();
    expect(resolveModel("llama3.2:1b", installed)).toBeNull();
    expect(resolveModel("llama3", installed)).toBeNull();
  });
});
