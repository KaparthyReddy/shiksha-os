"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/lib/api";
import { fail, type FormState } from "@/lib/form";

export async function acceptDraftsAction(_: FormState, fd: FormData): Promise<FormState> {
  const raw = fd.get("payload");
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 100_000) {
    return { status: "error", message: "There's nothing to save. Generate some drafts first." };
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { status: "error", message: "The drafts couldn't be read. Reload the page and try again." };
  }
  // The API checks every field again, so nothing here needs to be trusted.
  const r = await apiSend<{ saved: number }>("POST", "/ai/question-drafts/accept", body);
  if (!r.ok) return fail(r);
  revalidatePath("/staff/questions");
  return { status: "success", message: `Saved ${r.data.saved} question(s) to the question bank.` };
}
