import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import FileUpload from "@/components/FileUpload";
import { Badge, Card, Label, inputClass } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { fmtSize } from "@/lib/format";
import type { BatchContent } from "@/lib/types";
import {
  createChapterAction, createLessonAction, deleteChapterAction, deleteLessonAction,
} from "../../learn-actions";

const KIND = { video: "Video", document: "Document", link: "Link" } as const;

export default async function StaffBatchContent({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params;

  let content: BatchContent;
  try {
    content = await api<BatchContent>(`/batches/${batchId}/content`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/staff/content" className="text-sm text-ink-500 hover:underline">
          ← Course content
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">{content.batch.name}</h1>
      </div>

      <Card title="New chapter">
        <ActionForm action={createChapterAction} submitLabel="Add chapter" inline>
          <input type="hidden" name="batchId" value={batchId} />
          <input name="title" required placeholder="Chapter 1: Kinematics" className={`${inputClass} !mt-0 w-80`} />
        </ActionForm>
      </Card>

      {content.chapters.length === 0 && <p className="text-sm text-ink-500">No chapters yet. Add the first one above.</p>}

      {content.chapters.map((ch) => (
        <Card key={ch.id}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">{ch.title}</h2>
            <ActionForm
              action={deleteChapterAction}
              submitLabel="Delete chapter"
              variant="plain"
              inline
              confirm={`Delete "${ch.title}" and its ${ch.lessons.length} lesson(s)?`}
            >
              <input type="hidden" name="id" value={ch.id} />
              <input type="hidden" name="batchId" value={batchId} />
            </ActionForm>
          </div>

          <div className="mt-3 divide-y divide-ink-900/5">
            {ch.lessons.length === 0 && <p className="py-2 text-sm text-ink-500">No lessons yet.</p>}
            {ch.lessons.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <Link href={`/learn/${l.id}`} className="font-medium hover:underline">
                    {l.title}
                  </Link>
                  <div className="text-xs text-ink-500">
                    {l.file ? `${l.file.name} · ${fmtSize(l.file.size)}` : (l.url ?? "")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{KIND[l.kind]}</Badge>
                  <ActionForm action={deleteLessonAction} submitLabel="Delete" variant="plain" inline confirm={`Delete "${l.title}"?`}>
                    <input type="hidden" name="id" value={l.id} />
                    <input type="hidden" name="batchId" value={batchId} />
                  </ActionForm>
                </div>
              </div>
            ))}
          </div>

          <details className="mt-3 border-t border-ink-100 pt-3">
            <summary className="cursor-pointer text-sm font-medium">Add a lesson</summary>
            <div className="mt-3">
              <ActionForm action={createLessonAction} submitLabel="Add lesson" className="grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="chapterId" value={ch.id} />
                <input type="hidden" name="batchId" value={batchId} />
                <Label text="Title">
                  <input name="title" required className={inputClass} />
                </Label>
                <Label text="Type">
                  <select name="kind" defaultValue="video" className={inputClass}>
                    <option value="video">Video (mp4 or webm upload)</option>
                    <option value="document">Document (PDF, slides, notes)</option>
                    <option value="link">Link (YouTube, Drive, anywhere)</option>
                  </select>
                </Label>
                <div className="sm:col-span-2">
                  <FileUpload name="fileId" label="File (for Video and Document)" hint="Up to 100 MB. For longer lectures, use the Link type instead." />
                </div>
                <Label text="Web address (for Link)">
                  <input name="url" placeholder="https://" className={inputClass} />
                </Label>
                <Label text="Length in minutes (optional)">
                  <input name="minutes" type="number" min={1} step="any" className={inputClass} />
                </Label>
                <div className="sm:col-span-2">
                  <Label text="Description (optional)">
                    <textarea name="description" rows={2} maxLength={1000} className={inputClass} />
                  </Label>
                </div>
              </ActionForm>
            </div>
          </details>
        </Card>
      ))}
    </div>
  );
}
