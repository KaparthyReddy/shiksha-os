"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/lib/api";
import { fail, field, uuid, type FormState } from "@/lib/form";

const problem = (message: string): FormState => ({ status: "error", message });
const success = (message: string): FormState => ({ status: "success", message });

export async function postAnnouncementAction(_: FormState, fd: FormData): Promise<FormState> {
  const title = field(fd, "title");
  const body = field(fd, "body");
  if (!title) return problem("Enter a title.");
  if (!body) return problem("Write the announcement.");
  const r = await apiSend<{ emailed: number }>("POST", "/announcements", {
    batchId: uuid(fd, "batchId"),
    title,
    body,
    sendEmail: field(fd, "sendEmail") === "on",
  });
  if (!r.ok) return fail(r);
  revalidatePath("/staff/announcements");
  revalidatePath("/student/announcements");
  return success(r.data.emailed > 0 ? `Posted. ${r.data.emailed} email(s) are on their way.` : "Posted.");
}

export async function deleteAnnouncementAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return problem("Announcement is missing. Reload the page and try again.");
  const r = await apiSend("DELETE", `/announcements/${id}`);
  if (!r.ok) return fail(r);
  revalidatePath("/staff/announcements");
  revalidatePath("/student/announcements");
  return success("Deleted.");
}
