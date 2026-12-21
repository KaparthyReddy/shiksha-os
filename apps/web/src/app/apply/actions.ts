"use server";

import { API_URL } from "@/lib/config";
import { field, uuid, type FormState } from "@/lib/form";

const problem = (message: string): FormState => ({ status: "error", message });

export async function submitEnquiryAction(_: FormState, fd: FormData): Promise<FormState> {
  const institute = field(fd, "institute");
  const name = field(fd, "name");
  const phone = field(fd, "phone");
  if (!institute) return problem("This page is missing its institute. Reload it and try again.");
  if (!name) return problem("Enter your name.");
  if (!phone) return problem("Enter a phone number we can reach you on.");

  let res: Response;
  try {
    res = await fetch(`${API_URL}/public/enquiries`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        institute,
        name,
        phone,
        email: field(fd, "email"),
        guardianName: field(fd, "guardianName"),
        courseId: uuid(fd, "courseId"),
        message: field(fd, "message"),
        website: field(fd, "website"),
      }),
      cache: "no-store",
    });
  } catch {
    return problem("We couldn't reach the server. Please try again in a moment.");
  }
  if (res.status === 429) return problem("Too many requests. Please wait a minute and try again.");
  if (res.status === 400) {
    const data = await res.json().catch(() => null);
    return problem(data?.error?.code === "bad_request" ? data.error.message : "Please check the details you entered and try again.");
  }
  if (!res.ok) return problem("Something went wrong. Please try again in a moment.");
  return { status: "success", message: "Thank you! We've got your details and our team will be in touch soon." };
}
