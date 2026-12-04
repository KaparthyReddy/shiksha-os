import Link from "next/link";
import { api } from "@/lib/api";
import type { BatchRow } from "@/lib/types";

export default async function ContentHome() {
  const batches = await api<BatchRow[]>("/batches");
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Course content</h1>
      <p className="text-sm text-slate-600">Choose a batch to organise its chapters, videos and study material.</p>
      {batches.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
          No batches yet. Teachers see the batches an admin has assigned to them.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {batches.map((b) => (
            <Link key={b.id} href={`/staff/content/${b.id}`} className="rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50">
              <div className="font-medium">{b.name}</div>
              <div className="text-xs text-slate-500">{b.courseName}</div>
              <div className="mt-2 text-sm">{b.enrolled} students</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
