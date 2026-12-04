import { describe, it, expect } from "vitest";
import { signFile, signedFileUrl, verifyFileSignature } from "./signing";

const secret = "s".repeat(40);
const T = "b566ae8d-ef0b-4d5c-95f4-e6cd524c2e54";
const F = "0f9a7a1e-8a3c-4c43-9e63-6a8f2d7c1b10";
const now = 1_800_000_000_000;
const exp = Math.floor(now / 1000) + 600;
const sig = signFile(secret, T, F, exp);
const base = { secret, tenantId: T, fileId: F, exp, sig, nowMs: now };

describe("signed file links", () => {
  it("accepts a valid, unexpired link", () => {
    expect(verifyFileSignature(base)).toBe(true);
  });
  it("rejects a link at or after its expiry", () => {
    expect(verifyFileSignature({ ...base, nowMs: exp * 1000 })).toBe(false);
    expect(verifyFileSignature({ ...base, nowMs: exp * 1000 + 1 })).toBe(false);
  });
  it("rejects any tampering: another file, tenant, expiry, signature or secret", () => {
    expect(verifyFileSignature({ ...base, fileId: "11111111-2222-4333-8444-555555555555" })).toBe(false);
    expect(verifyFileSignature({ ...base, tenantId: "11111111-2222-4333-8444-555555555555" })).toBe(false);
    expect(verifyFileSignature({ ...base, exp: exp + 3600 })).toBe(false);
    expect(verifyFileSignature({ ...base, sig: sig.slice(0, -1) + (sig.endsWith("a") ? "b" : "a") })).toBe(false);
    expect(verifyFileSignature({ ...base, sig: "" })).toBe(false);
    expect(verifyFileSignature({ ...base, secret: "x".repeat(40) })).toBe(false);
  });
  it("builds a URL that verifies", () => {
    const url = new URL(signedFileUrl("http://localhost:4000", secret, T, F, 300, now));
    expect(url.pathname).toBe(`/files/${T}/${F}`);
    expect(
      verifyFileSignature({ secret, tenantId: T, fileId: F, exp: Number(url.searchParams.get("exp")), sig: url.searchParams.get("sig")!, nowMs: now }),
    ).toBe(true);
  });
});
