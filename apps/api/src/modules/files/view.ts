import { createHmac } from "node:crypto";
import { env } from "../../env";
import { signedFileUrl } from "./signing";

/** Signing key for file links, derived from the access secret so there's one less secret to manage. */
export const FILE_SECRET = createHmac("sha256", env.JWT_ACCESS_SECRET).update("file-urls").digest("hex");

export const VIDEO_TTL = 4 * 3600;
export const FILE_TTL = 1800;

export interface FileRow {
  id: string;
  originalName: string;
  mime: string;
  sizeBytes: number;
}

/** What the API returns for a file the caller is allowed to open: details plus a short-lived signed link. */
export function fileView(f: FileRow, tenantId: string, ttlSeconds = FILE_TTL) {
  return {
    id: f.id,
    name: f.originalName,
    size: f.sizeBytes,
    mime: f.mime,
    url: signedFileUrl(env.PUBLIC_API_URL, FILE_SECRET, tenantId, f.id, ttlSeconds),
  };
}
