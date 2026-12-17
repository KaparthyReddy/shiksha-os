import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { Badge, Card, Label, Pager, Table, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import { qs } from "@/lib/qs";
import type { BookRow, Paged } from "@/lib/types";
import { addBookAction, deleteBookAction, issueBookAction, setCopiesAction } from "../library-actions";

const PAGE_SIZE = 15;

export default async function AdminLibrary({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim() || undefined;
  const list = await api<Paged<BookRow>>(`/books${qs({ q, page, pageSize: PAGE_SIZE })}`);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-ink-950 font-semibold">Library</h1>
        <Link href="/admin/library/loans" className="rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70">
          Loans and fines
        </Link>
      </div>

      <Card title="Add a book">
        <ActionForm action={addBookAction} submitLabel="Add book" className="grid gap-4 sm:grid-cols-2">
          <Label text="Title">
            <input name="title" required className={inputClass} />
          </Label>
          <Label text="Author">
            <input name="author" required className={inputClass} />
          </Label>
          <Label text="ISBN (optional)">
            <input name="isbn" className={inputClass} />
          </Label>
          <Label text="Category (optional)">
            <input name="category" placeholder="Physics" className={inputClass} />
          </Label>
          <Label text="Copies">
            <input name="copies" type="number" min={1} max={1000} defaultValue={1} required className={inputClass} />
          </Label>
        </ActionForm>
      </Card>

      <form method="get" className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search title, author, ISBN or category"
          className="w-80 rounded-xl border border-ink-200 px-3 py-2 text-sm outline-none focus:border-aqua-400 focus:ring-4 focus:ring-aqua-300/30"
        />
        <button className="rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70">Search</button>
      </form>

      <Table head={["Book", "Available", "Issue to a student", "Copies", ""]}>
        {list.items.length === 0 && (
          <tr>
            <td colSpan={5} className="px-4 py-6 text-ink-500">
              No books found.
            </td>
          </tr>
        )}
        {list.items.map((b) => (
          <tr key={b.id}>
            <td className="px-4 py-3">
              <div className="font-medium">{b.title}</div>
              <div className="text-xs text-ink-500">
                {b.author}
                {b.category ? ` · ${b.category}` : ""}
                {b.isbn ? ` · ${b.isbn}` : ""}
              </div>
            </td>
            <td className="px-4 py-3">
              <Badge tone={b.available > 0 ? "green" : "red"}>
                {b.available} of {b.copies}
              </Badge>
            </td>
            <td className="px-4 py-3">
              {b.available > 0 ? (
                <ActionForm action={issueBookAction} submitLabel="Issue" inline>
                  <input type="hidden" name="bookId" value={b.id} />
                  <input name="rollNo" required placeholder="Roll number" className="w-36 rounded-xl border border-ink-200 px-3 py-2 text-sm" />
                </ActionForm>
              ) : (
                <span className="text-xs text-ink-500">All copies are out</span>
              )}
            </td>
            <td className="px-4 py-3">
              <ActionForm action={setCopiesAction} submitLabel="Set" variant="plain" inline>
                <input type="hidden" name="id" value={b.id} />
                <input name="copies" type="number" min={1} max={1000} defaultValue={b.copies} className="w-20 rounded-xl border border-ink-200 px-3 py-2 text-sm" />
              </ActionForm>
            </td>
            <td className="px-4 py-3 text-right">
              <ActionForm action={deleteBookAction} submitLabel="Delete" variant="plain" inline confirm={`Delete "${b.title}"?`}>
                <input type="hidden" name="id" value={b.id} />
              </ActionForm>
            </td>
          </tr>
        ))}
      </Table>

      <Pager page={page} pageSize={PAGE_SIZE} total={list.total} hrefFor={(p) => `/admin/library${qs({ q, page: p > 1 ? p : undefined })}`} />
      <p className="text-xs text-ink-500">Loans last 14 days. A student can hold 3 books, and can&apos;t borrow while one is overdue. The fine is ₹2 a day.</p>
    </div>
  );
}
