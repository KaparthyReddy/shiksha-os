import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type { BatchContent } from "@/lib/types";

const KIND = { video: "Video", document: "Document", link: "Link" } as const;

export default async function StudentBatchContent({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params;

  let content: BatchContent;
  try {
    content = await api<BatchContent>(`/batches/${batchId}/content`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }

  const all = content.chapters.flatMap((c) => c.lessons);
  const done = all.filter((l) => l.progress?.completed).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl text-ink-950 font-semibold">{content.batch.name}</h1>
        <p className="text-sm text-ink-500">
          {done} of {all.length} lessons done
        </p>
      </div>

      {content.chapters.length === 0 && <p className="text-sm text-ink-500">Nothing has been added yet.</p>}

      {content.chapters.map((ch) => (
        <Card key={ch.id} title={ch.title}>
          <div className="divide-y divide-ink-900/5">
            {ch.lessons.length === 0 && <p className="py-2 text-sm text-ink-500">No lessons in this chapter yet.</p>}
            {ch.lessons.map((l) => (
              <Link key={l.id} href={`/learn/${l.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-white/60">
                <div className="min-w-0">
                  <div className="font-medium">{l.title}</div>
                  {l.description && <div className="truncate text-xs text-ink-500">{l.description}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge>{KIND[l.kind]}</Badge>
                  {l.progress?.completed ? (
                    <Badge tone="green">Done</Badge>
                  ) : l.progress && l.progress.percent > 0 ? (
                    <Badge tone="amber">{Math.round(l.progress.percent)}%</Badge>
                  ) : null}
                </div>
              </Link>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
