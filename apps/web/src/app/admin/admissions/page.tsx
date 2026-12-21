import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import Stat from "@/components/Stat";
import { Badge, Card, Label, Pager, Table, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import { LEAD_STATUSES, LEAD_STATUS_LABEL, LEAD_STATUS_TONE } from "@/lib/admissions";
import { qs } from "@/lib/qs";
import type { CourseRow, Funnel, LeadRow, Paged, Tenant } from "@/lib/types";
import { addLeadAction } from "../admission-actions";

const PAGE_SIZE = 15;

export default async function AdmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim() || undefined;
  const status = LEAD_STATUSES.find((s) => s === sp.status);

  const [funnel, courses, tenant, list] = await Promise.all([
    api<Funnel>("/leads/funnel"),
    api<CourseRow[]>("/courses"),
    api<Tenant>("/tenant"),
    api<Paged<LeadRow>>(`/leads${qs({ q, status, page, pageSize: PAGE_SIZE })}`),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold text-ink-950">Admissions</h1>
        <Link href="/admin/admissions/merit" className="rounded-xl border border-ink-200 bg-white/70 px-4 py-2 text-sm font-medium hover:bg-white">
          Merit list
        </Link>
      </div>

      <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
        {LEAD_STATUSES.map((s) => (
          <Link key={s} href={`/admin/admissions${qs({ status: s })}`}>
            <Stat label={LEAD_STATUS_LABEL[s]!} value={String(funnel.byStatus[s] ?? 0)} />
          </Link>
        ))}
      </section>
      <p className="text-sm text-ink-600">
        {funnel.total} enquiries in all
        {funnel.conversion !== null ? `, ${funnel.conversion}% admitted` : ""}
        {funnel.followUpsDue > 0 ? `, ${funnel.followUpsDue} follow-up(s) due` : ""}.
      </p>

      <Card title="Your public enquiry form">
        <p className="text-sm text-ink-700">
          Share this address, with your website in front of it:{" "}
          <Link href={`/apply/${tenant.slug}`} className="font-mono text-aqua-700 hover:underline">
            /apply/{tenant.slug}
          </Link>
        </p>
        <p className="mt-1 text-xs text-ink-500">Anyone can open it without signing in. Spam is filtered, and repeat enquiries from the same phone number within a day are merged.</p>
      </Card>

      <details className="glass rounded-2xl p-5">
        <summary className="cursor-pointer text-sm font-semibold">Add an enquiry</summary>
        <div className="mt-4">
          <ActionForm action={addLeadAction} submitLabel="Add enquiry" className="grid gap-4 sm:grid-cols-2">
            <Label text="Name">
              <input name="name" required className={inputClass} />
            </Label>
            <Label text="Phone">
              <input name="phone" required type="tel" className={inputClass} />
            </Label>
            <Label text="Email (needed to admit them)">
              <input name="email" type="email" className={inputClass} />
            </Label>
            <Label text="Parent or guardian (optional)">
              <input name="guardianName" className={inputClass} />
            </Label>
            <Label text="Course (optional)">
              <select name="courseId" defaultValue="" className={inputClass}>
                <option value="">Not chosen</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Label>
            <Label text="How did they reach us?">
              <select name="source" defaultValue="walk-in" className={inputClass}>
                <option value="walk-in">Walk-in</option>
                <option value="phone">Phone call</option>
                <option value="referral">Referral</option>
                <option value="other">Other</option>
              </select>
            </Label>
          </ActionForm>
        </div>
      </details>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, phone, email or admission no."
          className="w-72 rounded-xl border border-ink-200 bg-white/80 px-3.5 py-2 text-sm outline-none focus:border-aqua-400 focus:ring-4 focus:ring-aqua-300/30"
        />
        <select name="status" defaultValue={status ?? ""} className="rounded-xl border border-ink-200 bg-white/80 px-3 py-2 text-sm">
          <option value="">All statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {LEAD_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button className="rounded-xl border border-ink-200 bg-white/70 px-4 py-2 text-sm hover:bg-white">Filter</button>
      </form>

      <Table head={["Enquiry", "Course", "Status", "Follow-up", "Score", "Added"]}>
        {list.items.length === 0 && (
          <tr>
            <td colSpan={6} className="px-4 py-6 text-ink-500">
              No enquiries found.
            </td>
          </tr>
        )}
        {list.items.map((l) => (
          <tr key={l.id}>
            <td className="px-4 py-3">
              <Link href={`/admin/admissions/${l.id}`} className="font-medium hover:underline">
                {l.name}
              </Link>
              <div className="text-xs text-ink-500">
                {l.phone}
                {l.admissionNo ? ` · ${l.admissionNo}` : ""}
              </div>
            </td>
            <td className="px-4 py-3 text-ink-600">{l.courseName ?? "—"}</td>
            <td className="px-4 py-3">
              <Badge tone={LEAD_STATUS_TONE[l.status as keyof typeof LEAD_STATUS_TONE] ?? "slate"}>{LEAD_STATUS_LABEL[l.status] ?? l.status}</Badge>
            </td>
            <td className="px-4 py-3 text-xs text-ink-600">
              {l.nextFollowUpOn ?? "—"} {l.followUpDue && <Badge tone="red">due</Badge>}
            </td>
            <td className="px-4 py-3">{l.entranceScore ?? "—"}</td>
            <td className="px-4 py-3 text-xs text-ink-600">{l.createdAt.slice(0, 10)}</td>
          </tr>
        ))}
      </Table>

      <Pager page={page} pageSize={PAGE_SIZE} total={list.total} hrefFor={(p) => `/admin/admissions${qs({ q, status, page: p > 1 ? p : undefined })}`} />
    </div>
  );
}
