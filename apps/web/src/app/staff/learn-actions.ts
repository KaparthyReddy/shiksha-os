"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiSend } from "@/lib/api";
import { localToIso } from "@/lib/date";
import { fail, field, uuid, type FormState } from "@/lib/form";

const problem = (message: string): FormState => ({ status: "error", message });
const success = (message: string): FormState => ({ status: "success", message });
const missing = (what: string) => problem(`${what} is missing. Reload the page and try again.`);
const KINDS = ["video", "document", "link"];

// ======================= Content =======================
export async function createChapterAction(_: FormState, fd: FormData): Promise<FormState> {
  const batchId = uuid(fd, "batchId");
  if (!batchId) return missing("Batch");
  const r = await apiSend("POST", `/batches/${batchId}/chapters`, { title: field(fd, "title") });
  if (!r.ok) return fail(r);
  revalidatePath(`/staff/content/${batchId}`);
  return success("Chapter added.");
}

export async function deleteChapterAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  const batchId = uuid(fd, "batchId");
  if (!id || !batchId) return missing("Chapter");
  const r = await apiSend("DELETE", `/chapters/${id}`);
  if (!r.ok) return fail(r);
  revalidatePath(`/staff/content/${batchId}`);
  return success("Chapter deleted.");
}

export async function createLessonAction(_: FormState, fd: FormData): Promise<FormState> {
  const chapterId = uuid(fd, "chapterId");
  const batchId = uuid(fd, "batchId");
  if (!chapterId || !batchId) return missing("Chapter");
  const kind = field(fd, "kind");
  if (!kind || !KINDS.includes(kind)) return problem("Choose a lesson type.");

  const minutes = Number(field(fd, "minutes") ?? "");
  const durationSeconds = Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60) : undefined;

  const fileId = uuid(fd, "fileId");
  if (kind !== "link" && !fileId) return problem("Choose a file and wait for it to finish uploading before saving.");

  const r = await apiSend("POST", `/chapters/${chapterId}/lessons`, {
    title: field(fd, "title"),
    description: field(fd, "description"),
    kind,
    fileId: kind === "link" ? undefined : fileId,
    url: kind === "link" ? field(fd, "url") : undefined,
    durationSeconds,
  });
  if (!r.ok) return fail(r);
  revalidatePath(`/staff/content/${batchId}`);
  return success("Lesson added.");
}

export async function deleteLessonAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  const batchId = uuid(fd, "batchId");
  if (!id || !batchId) return missing("Lesson");
  const r = await apiSend("DELETE", `/lessons/${id}`);
  if (!r.ok) return fail(r);
  revalidatePath(`/staff/content/${batchId}`);
  return success("Lesson deleted.");
}

// ======================= Assignments =======================
export async function createAssignmentAction(_: FormState, fd: FormData): Promise<FormState> {
  const batchId = uuid(fd, "batchId");
  if (!batchId) return problem("Choose a batch.");
  const title = field(fd, "title");
  if (!title) return problem("Enter a title.");
  const rawDue = field(fd, "dueAt");
  const dueAt = rawDue ? localToIso(rawDue) : null;
  if (!dueAt) return problem("Pick the deadline.");
  const maxMarks = Number(field(fd, "maxMarks") ?? "100");
  if (!Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) return problem("Maximum marks must be between 1 and 1000.");

  const r = await apiSend("POST", "/assignments", {
    batchId,
    title,
    instructions: field(fd, "instructions"),
    dueAt,
    maxMarks,
    allowLate: field(fd, "allowLate") === "on",
    attachmentFileId: uuid(fd, "attachmentFileId"),
  });
  if (!r.ok) return fail(r);
  revalidatePath("/staff/assignments");
  return success("Assignment created. Students in the batch can see it now.");
}

export async function gradeAssignmentAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  const studentId = uuid(fd, "studentId");
  if (!id || !studentId) return missing("Submission");
  const score = Number(field(fd, "score") ?? "");
  if (!Number.isFinite(score)) return problem("Enter a score.");
  const r = await apiSend("POST", `/assignments/${id}/grade`, { studentId, score, feedback: field(fd, "feedback") });
  if (!r.ok) return fail(r);
  revalidatePath(`/staff/assignments/${id}`);
  revalidatePath("/staff/assignments");
  return success(`Saved: ${(r.data as { score: number }).score}.`);
}

export async function deleteAssignmentAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Assignment");
  const r = await apiSend("DELETE", `/assignments/${id}`);
  if (!r.ok) return fail(r);
  revalidatePath("/staff/assignments");
  redirect("/staff/assignments");
}
