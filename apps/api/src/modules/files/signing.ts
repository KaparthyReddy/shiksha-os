import { createHmac, timingSafeEqual } from "node:crypto";

export function signFile(secret: string, tenantId: string, fileId: string, exp: number): string {
  return createHmac("sha256", secret).update(`file|${tenantId}|${fileId}|${exp}`).digest("base64url");
}

export function verifyFileSignature(i: {
  secret: string;
  tenantId: string;
  fileId: string;
  exp: number;
  sig: string;
  nowMs: number;
}): boolean {
  if (!Number.isInteger(i.exp) || i.exp * 1000 <= i.nowMs) return false;
  const want = Buffer.from(signFile(i.secret, i.tenantId, i.fileId, i.exp));
  const got = Buffer.from(i.sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function signedFileUrl(
  base: string,
  secret: string,
  tenantId: string,
  fileId: string,
  ttlSeconds: number,
  nowMs = Date.now(),
): string {
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  return `${base}/files/${tenantId}/${fileId}?exp=${exp}&sig=${signFile(secret, tenantId, fileId, exp)}`;
}
