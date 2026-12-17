import Link from "next/link";
import { Badge, Card, Pager, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { inr } from "@/lib/format";
import { qs } from "@/lib/qs";
import type { BookRow, Me, MyLoan, Paged } from "@/lib/types";

const PAGE_SIZE = 15;

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim() || undefined;

  const me = await api<Me>("/auth/me");
  const [list, loans] = await Promise.all([
    api<Paged<BookRow>>(`/books${qs({ q, page, pageSize: PAGE_SIZE })}`),
    me.role === "student" ? api<MyLoan[]>("/me/loans") : Promise.resolve([] as MyLoan[]),
  ]);
  const current = loans.filter((l) => !l.returnedAt);
  const owed = loans.reduce((s, l) => s + (l.finePaise > 0 && !l.fineCollected ? l.finePaise : 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-ink-950 font-semibold">Library</h1>
        {me.role === "admin" && (
          <Link href="/admin/library" className="rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70">
            Manage the library
          </Link>
        )}
      </div>

      {me.role === "student" && (
        <Card title="My books">
          {current.length === 0 && <p className="text-sm text-ink-500">You have no books out right now.</p>}
          <div className="divide-y divide-ink-900/5">
            {current.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div>
                  <div className="font-medium">{l.bookTitle}</div>
                  <div className="text-xs text-ink-500">{l.author}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-600">Due {l.dueOn}</span>
                  {l.overdue ? <Badge tone="red">Overdue, fine so far {inr(l.finePaise)}</Badge> : <Badge tone="amber">On loan</Badge>}
                </div>
              </div>
            ))}
          </div>
          {owed > 0 && <p className="mt-3 text-sm text-danger-600">Unpaid library fines: {inr(owed)}. Please pay at the library desk.</p>}
        </Card>
      )}

      <form method="get" className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search title, author, ISBN or category"
          className="w-80 rounded-xl border border-ink-200 px-3 py-2 text-sm outline-none focus:border-aqua-400 focus:ring-4 focus:ring-aqua-300/30"
        />
        <button className="rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70">Search</button>
      </form>

      <Table head={["Book", "Category", "Availability"]}>
        {list.items.length === 0 && (
          <tr>
            <td colSpan={3} className="px-4 py-6 text-ink-500">
              No books found.
            </td>
          </tr>
        )}
        {list.items.map((b) => (
          <tr key={b.id}>
            <td className="px-4 py-3">
              <div className="font-medium">{b.title}</div>
              <div className="text-xs text-ink-500">{b.author}</div>
            </td>
            <td className="px-4 py-3 text-ink-600">{b.category ?? "—"}</td>
            <td className="px-4 py-3">
              <Badge tone={b.available > 0 ? "green" : "red"}>{b.available > 0 ? `${b.available} available` : "All out"}</Badge>
            </td>
          </tr>
        ))}
      </Table>

      <Pager page={page} pageSize={PAGE_SIZE} total={list.total} hrefFor={(p) => `/library${qs({ q, page: p > 1 ? p : undefined })}`} />
    </div>
  );
}
