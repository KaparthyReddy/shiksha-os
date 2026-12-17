import Link from "next/link";
import type { ReactNode } from "react";

export const inputClass =
  "mt-1 w-full rounded-xl border border-ink-200 bg-white/80 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300 focus:border-aqua-400 focus:outline-none focus:ring-4 focus:ring-aqua-300/30";

export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-2xl p-5 ${className}`}>
      {title && <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">{title}</h2>}
      {children}
    </section>
  );
}

export function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-ink-800">
      {text}
      {children}
    </label>
  );
}

const tones = {
  green: "bg-aqua-100 text-aqua-700",
  slate: "bg-ink-100 text-ink-700",
  amber: "bg-marigold-300/40 text-marigold-700",
  red: "bg-danger-600/10 text-danger-600",
};

export function Badge({ tone = "slate", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="glass overflow-x-auto rounded-2xl">
      <table className="w-full text-sm">
        <thead className="text-left text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">
          <tr>
            {head.map((h, i) => (
              <th key={`${h}-${i}`} className="px-4 py-3.5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-900/5 [&_tr:hover]:bg-white/60">{children}</tbody>
      </table>
    </div>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  hrefFor,
}: {
  page: number;
  pageSize: number;
  total: number;
  hrefFor: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const on = "rounded-xl border border-ink-200 bg-white/70 px-3.5 py-1.5 text-sm text-ink-800 hover:bg-white";
  const off = "rounded-xl border border-ink-100 px-3.5 py-1.5 text-sm text-ink-300";
  return (
    <div className="flex items-center justify-between text-sm text-ink-500">
      <span>{total === 0 ? "No results" : `Showing ${from}–${to} of ${total}`}</span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={on}>
            Previous
          </Link>
        ) : (
          <span className={off}>Previous</span>
        )}
        {page < pages ? (
          <Link href={hrefFor(page + 1)} className={on}>
            Next
          </Link>
        ) : (
          <span className={off}>Next</span>
        )}
      </div>
    </div>
  );
}
