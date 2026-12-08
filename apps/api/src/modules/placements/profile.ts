import { enrollments, eq, type Tx } from "@shiksha/db";
import { loadReportCard } from "../reports/service";
import { overallPercentage, type Profile } from "./rules";

/** The numbers eligibility is judged on, from the same data as the report card (released exams only). */
export async function studentProfile(tx: Tx, tenantId: string, studentId: string): Promise<Profile> {
  const card = await loadReportCard(tx, tenantId, studentId);
  const batches = await tx.select({ id: enrollments.batchId }).from(enrollments).where(eq(enrollments.studentId, studentId));
  return {
    percentage: card ? overallPercentage(card.exams) : null,
    attendance: card?.attendance.percentage ?? null,
    batchIds: batches.map((b) => b.id),
  };
}
