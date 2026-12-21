import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import Mark from "@/components/Mark";
import { Label, inputClass } from "@/components/ui";
import { API_URL } from "@/lib/config";
import { submitEnquiryAction } from "../actions";

interface Institute {
  name: string;
  courses: { id: string; name: string }[];
}

async function load(slug: string): Promise<Institute | null> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/public/institutes/${encodeURIComponent(slug)}`, { cache: "no-store" });
  } catch {
    throw new Error("The admissions page is temporarily unavailable. Please try again shortly.");
  }
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error("The admissions page is temporarily unavailable. Please try again shortly.");
  return (await res.json()) as Institute;
}

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const institute = await load(slug);
  if (!institute) notFound();

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden p-6">
      <div
        aria-hidden="true"
        className="grid-paper pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]"
      />
      <div className="glass contour relative w-full max-w-xl rounded-3xl p-8 md:p-10">
        <div className="flex items-center gap-2.5">
          <Mark className="h-8 w-8" />
          <span className="font-display text-xl font-semibold text-ink-950">{institute.name}</span>
        </div>
        <h1 className="font-display mt-6 text-3xl font-semibold tracking-tight text-ink-950">Enquire about admission</h1>
        <p className="mt-2 text-sm text-ink-600">Tell us a little about you and our admissions team will get back to you.</p>

        <div className="mt-6">
          <ActionForm action={submitEnquiryAction} submitLabel="Send enquiry" className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="institute" value={slug} />
            <Label text="Your name">
              <input name="name" required maxLength={120} autoComplete="name" className={inputClass} />
            </Label>
            <Label text="Phone number">
              <input name="phone" required type="tel" maxLength={30} autoComplete="tel" className={inputClass} />
            </Label>
            <Label text="Email (optional)">
              <input name="email" type="email" maxLength={200} autoComplete="email" className={inputClass} />
            </Label>
            <Label text="Parent or guardian (optional)">
              <input name="guardianName" maxLength={120} className={inputClass} />
            </Label>
            {institute.courses.length > 0 && (
              <div className="sm:col-span-2">
                <Label text="Course you are interested in (optional)">
                  <select name="courseId" defaultValue="" className={inputClass}>
                    <option value="">Not sure yet</option>
                    {institute.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Label>
              </div>
            )}
            <div className="sm:col-span-2">
              <Label text="Anything you'd like us to know (optional)">
                <textarea name="message" rows={3} maxLength={1000} className={inputClass} />
              </Label>
            </div>
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Leave this empty
                <input name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
          </ActionForm>
        </div>
      </div>
    </main>
  );
}
