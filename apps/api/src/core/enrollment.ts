import { enrollments, and, eq, type Tx } from "@shiksha/db";
import type { AuthContext } from "./auth";
import { notFound } from "./errors";
import { requireBatchAccess } from "./batch-access";
import { studentIdOf } from "./people";

/**
 * Who may look at a batch's content: an enrolled student, or staff with access to the batch
 * (admins, and teachers assigned to it). Everyone else gets a 404 with no hint it exists.
 */
export async function requireBatchViewer(
  tx: Tx,
  auth: AuthContext,
  batchId: string,
): Promise<{ studentId: string | null }> {
  if (auth.role === "student") {
    const sid = await studentIdOf(tx, auth.userId);
    const [en] = await tx
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(and(eq(enrollments.batchId, batchId), eq(enrollments.studentId, sid)))
      .limit(1);
    if (!en) throw notFound("Not found");
    return { studentId: sid };
  }
  await requireBatchAccess(tx, auth, batchId);
  return { studentId: null };
}
