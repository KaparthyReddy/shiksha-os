import path from "node:path";
import { env } from "../../env";

const root = () => path.resolve(process.cwd(), env.STORAGE_LOCAL_DIR);

export const storageKey = (tenantId: string, fileId: string) => `${tenantId}/${fileId}`;

/** Maps a storage key to a path on disk, refusing anything that would escape the storage folder. */
export function pathFor(key: string): string {
  const base = root();
  const full = path.resolve(base, key);
  if (!full.startsWith(base + path.sep)) throw new Error("Invalid storage key");
  return full;
}
