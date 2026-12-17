import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { Badge, Pager, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/date";
import { inr } from "@/lib/format";
import { qs } from "@/lib/qs";
import type { LoanRow, Paged } from "@/lib/types";
import { collectFineAction, returnLoanAction } from "../../library-actions";

const PAGE_SIZE = 20;
const STATUSES: [string, string][] = [
  ["", "All loans"],
  ["open", "On loan"],
  ["overdue", "Overdue"],
  ["returned", "Returned"],
  ["fines", "Unpaid fines"],
];

export default async function LoansPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim() || undefined;
  const status = STATUSES.some(([v]) => v && v === sp.status) ? sp.status : undefined;
  const list = await api<Paged<LoanRow>>(`/loans${qs({ q, status, page, pageSize: PAGE_SIZE })}`);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/library" className="text-sm text-ink-500 hover:underline">
          ← Library
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">Loans</h1>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Book, student or roll number"
          className="w-64 rounded-xl border border-ink-200 px-3 py-2 text-sm outline-none focus:border-aqua-400 focus:ring-4 focus:ring-aqua-300/30"
        />
        <select name="status" defaultValue={status ?? ""} className="rounded-xl border border-ink-200 px-3 py-2 text-sm">
          {STATUSES.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
        <button className="rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70">Filter</button>
      </form>

      <Table head={["Book", "Student", "Issued", "Due", "Status", "Fine", ""]}>
        {list.items.length === 0 && (
          <tr>
            <td colSpan={7} className="px-4 py-6 text-ink-500">
              No loans found.
            </td>
          </tr>
        )}
        {list.items.map((l) => (
          <tr key={l.id}>
            <td className="px-4 py-3 font-medium">{l.bookTitle}</td>
            <td className="px-4 py-3">
              {l.studentName}
              <div className="text-xs text-ink-500">{l.rollNo}</div>
            </td>
            <td className="px-4 py-3 text-xs text-ink-600">{fmtDateTime(l.issuedAt)}</td>
            <td className="px-4 py-3 text-xs text-ink-600">{l.dueOn}</td>
            <td className="px-4 py-3">
              {l.returnedAt ? <Badge tone="green">Returned</Badge> : l.overdue ? <Badge tone="red">Overdue</Badge> : <Badge tone="amber">On loan</Badge>}
            </td>
            <td className="px-4 py-3">
              {l.accruedFinePaise > 0 ? (
                <span className={l.fineCollectedAt ? "text-ink-500" : "text-danger-600"}>
                  {inr(l.accruedFinePaise)}
                  {l.fineCollectedAt ? " (collected)" : l.returnedAt ? "" : " so far"}
                </span>
              ) : (
                "—"
              )}
            </td>
            <td className="px-4 py-3 text-right">
              {!l.returnedAt && (
                <ActionForm action={returnLoanAction} submitLabel="Return" inline>
                  <input type="hidden" name="id" value={l.id} />
                </ActionForm>
              )}
              {l.returnedAt && l.finePaise > 0 && !l.fineCollectedAt && (
                <ActionForm action={collectFineAction} submitLabel="Collect fine" variant="plain" inline confirm={`Collect ${inr(l.finePaise)}?`}>
                  <input type="hidden" name="id" value={l.id} />
                </ActionForm>
              )}
            </td>
          </tr>
        ))}
      </Table>

      <Pager page={page} pageSize={PAGE_SIZE} total={list.total} hrefFor={(p) => `/admin/library/loans${qs({ q, status, page: p > 1 ? p : undefined })}`} />
    </div>
  );
}
