"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/lib/api";
import { fail, field, uuid, type FormState } from "@/lib/form";

const problem = (message: string): FormState => ({ status: "error", message });
const success = (message: string): FormState => ({ status: "success", message });

export async function markLessonDoneAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return problem("Lesson is missing. Reload the page and try again.");
  const r = await apiSend("PUT", `/lessons/${id}/progress`, { completed: true });
  if (!r.ok) return fail(r);
  revalidatePath(`/learn/${id}`);
  revalidatePath("/student/content");
  return success("Marked as done.");
}

export async function submitAssignmentAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return problem("Assignment is missing. Reload the page and try again.");
  const r = await apiSend<{ late: boolean }>("PUT", `/me/assignments/${id}/submission`, {
    textAnswer: field(fd, "textAnswer"),
    fileId: uuid(fd, "fileId"),
    keepFile: field(fd, "keepFile") === "on",
  });
  if (!r.ok) return fail(r);
  revalidatePath(`/student/assignments/${id}`);
  revalidatePath("/student/assignments");
  return success(r.data.late ? "Submitted. It was marked late." : "Submitted. You can change it until the deadline.");
}
