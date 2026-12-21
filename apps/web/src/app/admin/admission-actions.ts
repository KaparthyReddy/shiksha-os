"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/lib/api";
import { fail, field, nullable, uuid, type FormState } from "@/lib/form";

const problem = (message: string): FormState => ({ status: "error", message });
const success = (message: string, secret?: { label: string; value: string }): FormState => ({ status: "success", message, secret });
const missing = (what: string) => problem(`${what} is missing. Reload the page and try again.`);

function refresh(id?: string) {
  revalidatePath("/admin/admissions");
  revalidatePath("/admin/admissions/merit");
  revalidatePath("/admin");
  if (id) revalidatePath(`/admin/admissions/${id}`);
}

export async function addLeadAction(_: FormState, fd: FormData): Promise<FormState> {
  const r = await apiSend("POST", "/leads", {
    name: field(fd, "name"),
    phone: field(fd, "phone"),
    email: field(fd, "email"),
    guardianName: field(fd, "guardianName"),
    courseId: uuid(fd, "courseId"),
    message: field(fd, "message"),
    source: field(fd, "source") ?? "walk-in",
  });
  if (!r.ok) return fail(r);
  refresh();
  return success("Enquiry added.");
}

export async function updateLeadAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Enquiry");
  const rawScore = field(fd, "entranceScore");
  let entranceScore: number | null = null;
  if (rawScore !== undefined) {
    const n = Number(rawScore);
    if (!Number.isFinite(n) || n < 0 || n > 10000) return problem("The entrance score must be a number from 0 to 10000.");
    entranceScore = n;
  }
  const r = await apiSend("PATCH", `/leads/${id}`, {
    status: field(fd, "status"),
    name: field(fd, "name"),
    email: nullable(fd, "email"),
    guardianName: nullable(fd, "guardianName"),
    courseId: uuid(fd, "courseId") ?? null,
    nextFollowUpOn: nullable(fd, "nextFollowUpOn"),
    entranceScore,
  });
  if (!r.ok) return fail(r);
  refresh(id);
  return success("Saved.");
}

export async function addNoteAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Enquiry");
  const r = await apiSend("POST", `/leads/${id}/notes`, { body: field(fd, "body") });
  if (!r.ok) return fail(r);
  refresh(id);
  return success("Note added.");
}

export async function convertLeadAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Enquiry");
  const batchId = uuid(fd, "batchId");
  if (!batchId) return problem("Choose a batch first.");
  const r = await apiSend<{ admissionNo: string; temporaryPassword: string }>("POST", `/leads/${id}/convert`, { batchId });
  if (!r.ok) return fail(r);
  refresh(id);
  return success(`Admitted as ${r.data.admissionNo}. The student account is ready.`, {
    label: "Temporary password (shown once, so copy it now)",
    value: r.data.temporaryPassword,
  });
}
