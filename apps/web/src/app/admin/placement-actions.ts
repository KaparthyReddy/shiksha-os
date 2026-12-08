"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiRead, apiSend } from "@/lib/api";
import { localToIso } from "@/lib/date";
import { fail, field, uuid, type FormState } from "@/lib/form";
import { qs } from "@/lib/qs";
import type { Paged } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const problem = (message: string): FormState => ({ status: "error", message });
const success = (message: string): FormState => ({ status: "success", message });
const missing = (what: string) => problem(`${what} is missing. Reload the page and try again.`);

function optionalPercent(fd: FormData, key: string): { ok: true; value: number | undefined } | { ok: false } {
  const raw = field(fd, key);
  if (raw === undefined) return { ok: true, value: undefined };
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? { ok: true, value: n } : { ok: false };
}

export async function createDriveAction(_: FormState, fd: FormData): Promise<FormState> {
  const companyName = field(fd, "companyName");
  const title = field(fd, "title");
  if (!companyName) return problem("Enter the company name.");
  if (!title) return problem("Enter the role.");
  const rawDeadline = field(fd, "deadlineAt");
  const deadlineAt = rawDeadline ? localToIso(rawDeadline) : null;
  if (!deadlineAt) return problem("Pick the application deadline.");
  const minP = optionalPercent(fd, "minPercentage");
  const minA = optionalPercent(fd, "minAttendance");
  if (!minP.ok) return problem("Minimum exam average must be between 0 and 100.");
  if (!minA.ok) return problem("Minimum attendance must be between 0 and 100.");

  const r = await apiSend<{ id: string }>("POST", "/drives", {
    companyName,
    title,
    description: field(fd, "description"),
    packageText: field(fd, "packageText"),
    location: field(fd, "location"),
    deadlineAt,
    minPercentage: minP.value,
    minAttendance: minA.value,
    batchIds: fd.getAll("batchId").filter((v): v is string => typeof v === "string" && UUID.test(v)),
  });
  if (!r.ok) return fail(r);
  revalidatePath("/admin/placements");
  redirect(`/admin/placements/${r.data.id}`);
}

async function driveToggle(fd: FormData, path: "close" | "reopen", done: string): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Drive");
  const r = await apiSend("POST", `/drives/${id}/${path}`);
  if (!r.ok) return fail(r);
  revalidatePath(`/admin/placements/${id}`);
  revalidatePath("/admin/placements");
  revalidatePath("/student/placements");
  return success(done);
}
export const closeDriveAction = async (_: FormState, fd: FormData) => driveToggle(fd, "close", "Drive closed.");
export const reopenDriveAction = async (_: FormState, fd: FormData) => driveToggle(fd, "reopen", "Drive reopened.");

export async function deleteDriveAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Drive");
  const r = await apiSend("DELETE", `/drives/${id}`);
  if (!r.ok) return fail(r);
  revalidatePath("/admin/placements");
  redirect("/admin/placements");
}

export async function addApplicantAction(_: FormState, fd: FormData): Promise<FormState> {
  const driveId = uuid(fd, "driveId");
  if (!driveId) return missing("Drive");
  const roll = field(fd, "rollNo");
  if (!roll) return problem("Enter the student's roll number.");

  const found = await apiRead<Paged<{ id: string; rollNo: string }>>(`/students${qs({ q: roll, pageSize: 20 })}`);
  if (!found.ok) return fail(found);
  const match = found.data.items.find((s) => s.rollNo.toLowerCase() === roll.toLowerCase());
  if (!match) return problem(`No student has roll number ${roll}.`);

  const override = field(fd, "override") === "on";
  const r = await apiSend<{ overridden: boolean }>("POST", `/drives/${driveId}/applications`, { studentId: match.id, override });
  if (!r.ok) {
    return problem(
      r.message + (r.message.includes("minimum") || r.message.includes("certain batches") || r.message.includes("recorded") || r.message.includes("released")
        ? " Tick \"Add even if not eligible\" to add them anyway."
        : ""),
    );
  }
  revalidatePath(`/admin/placements/${driveId}`);
  return success(r.data.overridden ? `Added ${roll}, marked as added by override.` : `Added ${roll}.`);
}

export async function moveApplicantAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  const driveId = uuid(fd, "driveId");
  const status = field(fd, "status");
  if (!id || !driveId || !status) return missing("Application");
  const r = await apiSend("PATCH", `/applications/${id}`, { status });
  if (!r.ok) return fail(r);
  revalidatePath(`/admin/placements/${driveId}`);
  revalidatePath("/student/placements");
  return success("Updated.");
}
