"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/lib/api";
import { fail, uuid, type FormState } from "@/lib/form";

export async function applyAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return { status: "error", message: "Drive is missing. Reload the page and try again." };
  const r = await apiSend("POST", `/me/drives/${id}/apply`);
  if (!r.ok) return fail(r);
  revalidatePath("/student/placements");
  return { status: "success", message: "Applied." };
}

export async function withdrawAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return { status: "error", message: "Drive is missing. Reload the page and try again." };
  const r = await apiSend("DELETE", `/me/drives/${id}/apply`);
  if (!r.ok) return fail(r);
  revalidatePath("/student/placements");
  return { status: "success", message: "Withdrawn." };
}
