"use server";

import { revalidatePath } from "next/cache";
import { apiRead, apiSend } from "@/lib/api";
import { fail, field, uuid, type FormState } from "@/lib/form";
import { qs } from "@/lib/qs";
import { inr } from "@/lib/format";
import type { Paged } from "@/lib/types";

const problem = (message: string): FormState => ({ status: "error", message });
const success = (message: string): FormState => ({ status: "success", message });
const missing = (what: string) => problem(`${what} is missing. Reload the page and try again.`);

function refresh() {
  revalidatePath("/admin/library");
  revalidatePath("/admin/library/loans");
  revalidatePath("/library");
}

export async function addBookAction(_: FormState, fd: FormData): Promise<FormState> {
  const copies = Number(field(fd, "copies") ?? "1");
  if (!Number.isInteger(copies) || copies < 1) return problem("Copies must be a whole number, at least 1.");
  const r = await apiSend("POST", "/books", {
    title: field(fd, "title"),
    author: field(fd, "author"),
    isbn: field(fd, "isbn"),
    category: field(fd, "category"),
    copies,
  });
  if (!r.ok) return fail(r);
  refresh();
  return success("Book added.");
}

export async function setCopiesAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Book");
  const copies = Number(field(fd, "copies") ?? "");
  if (!Number.isInteger(copies) || copies < 1) return problem("Copies must be a whole number, at least 1.");
  const r = await apiSend("PATCH", `/books/${id}`, { copies });
  if (!r.ok) return fail(r);
  refresh();
  return success("Saved.");
}

export async function deleteBookAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Book");
  const r = await apiSend("DELETE", `/books/${id}`);
  if (!r.ok) return fail(r);
  refresh();
  return success("Deleted.");
}

export async function issueBookAction(_: FormState, fd: FormData): Promise<FormState> {
  const bookId = uuid(fd, "bookId");
  if (!bookId) return missing("Book");
  const roll = field(fd, "rollNo");
  if (!roll) return problem("Enter the student's roll number.");

  const found = await apiRead<Paged<{ id: string; rollNo: string }>>(`/students${qs({ q: roll, pageSize: 20 })}`);
  if (!found.ok) return fail(found);
  const match = found.data.items.find((s) => s.rollNo.toLowerCase() === roll.toLowerCase());
  if (!match) return problem(`No student has roll number ${roll}.`);

  const r = await apiSend<{ dueOn: string }>("POST", `/books/${bookId}/issue`, { studentId: match.id });
  if (!r.ok) return fail(r);
  refresh();
  return success(`Issued to ${roll}. Due ${r.data.dueOn}.`);
}

export async function returnLoanAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Loan");
  const r = await apiSend<{ overdueDays: number; finePaise: number }>("POST", `/loans/${id}/return`);
  if (!r.ok) return fail(r);
  refresh();
  return success(r.data.finePaise > 0 ? `Returned, ${r.data.overdueDays} day(s) late. Fine ${inr(r.data.finePaise)}.` : "Returned.");
}

export async function collectFineAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = uuid(fd, "id");
  if (!id) return missing("Loan");
  const r = await apiSend("POST", `/loans/${id}/collect-fine`);
  if (!r.ok) return fail(r);
  refresh();
  return success("Fine collected.");
}
