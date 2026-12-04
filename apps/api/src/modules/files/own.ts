import { files, and, eq, type Tx } from "@shiksha/db";
import type { AuthContext } from "../../core/auth";
import { notFound } from "../../core/errors";

/** A file may only be attached by the person who uploaded it. */
export async function requireOwnFile(tx: Tx, auth: AuthContext, fileId: string) {
  const [f] = await tx
    .select()
    .from(files)
    .where(and(eq(files.id, fileId), eq(files.ownerId, auth.userId)))
    .limit(1);
  if (!f) throw notFound("That uploaded file wasn't found. Upload it again.");
  return f;
}
