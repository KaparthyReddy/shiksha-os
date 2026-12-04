import Link from "next/link";
import { redirect } from "next/navigation";
import { api } from "@/lib/api";
import type { MyBatch } from "@/lib/types";

export default async function StudentContentHome() {
  const batches = await api<MyBatch[]>("/me/batches");
  if (batches.length === 1) redirect(`/student/content/${batches[0]!.id}`);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Learn</h1>
      {batches.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">You aren&apos;t enrolled in a batch yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {batches.map((b) => (
            <Link key={b.id} href={`/student/content/${b.id}`} className="rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50">
              <div className="font-medium">{b.name}</div>
              <div className="text-xs text-slate-500">{b.courseName}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
