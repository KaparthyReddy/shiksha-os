"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/lib/api";
import { fail, uuid, type FormState } from "@/lib/form";

export async function markReadAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return { status: "error", message: "Announcement is missing. Reload the page and try again." };
  const r = await apiSend("POST", `/me/announcements/${id}/read`);
  if (!r.ok) return fail(r);
  revalidatePath("/student/announcements");
  return { status: "success", message: "Marked as read." };
}

export async function markAllReadAction(_: FormState): Promise<FormState> {
  const r = await apiSend("POST", "/me/announcements/read-all");
  if (!r.ok) return fail(r);
  revalidatePath("/student/announcements");
  return { status: "success", message: "All marked as read." };
}
