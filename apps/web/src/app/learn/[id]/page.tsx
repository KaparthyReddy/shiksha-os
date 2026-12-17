import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import VideoPlayer from "@/components/VideoPlayer";
import { Badge, Card, Table } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { fmtSize } from "@/lib/format";
import type { LessonDetail, LessonProgressRow, Me } from "@/lib/types";
import { markLessonDoneAction } from "../actions";

const KIND = { video: "Video", document: "Document", link: "Link" } as const;

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await api<Me>("/auth/me");
  const staff = me.role !== "student";

  let lesson: LessonDetail;
  try {
    lesson = await api<LessonDetail>(`/lessons/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const rows = staff ? await api<LessonProgressRow[]>(`/lessons/${id}/progress`) : [];
  const back = staff ? `/staff/content/${lesson.batchId}` : `/student/content/${lesson.batchId}`;

  return (
    <div className="space-y-6">
      <div>
        <Link href={back} className="text-sm text-ink-500 hover:underline">
          ← {lesson.batchName}
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">{lesson.title}</h1>
        <p className="text-sm text-ink-500">
          {lesson.chapterTitle} · {KIND[lesson.kind]}
          {lesson.progress?.completed ? " · Done" : lesson.progress ? ` · ${Math.round(lesson.progress.percent)}% watched` : ""}
        </p>
        {lesson.description && <p className="mt-2 max-w-2xl whitespace-pre-wrap text-sm text-ink-700">{lesson.description}</p>}
      </div>

      {lesson.kind === "video" && lesson.file && (
        <div className="max-w-3xl">
          <VideoPlayer lessonId={lesson.id} src={lesson.file.url} startAt={lesson.progress?.positionSeconds ?? 0} track={!staff} />
          <p className="mt-2 text-xs text-ink-500">If the video stops loading after a long break, reload the page for a fresh link.</p>
        </div>
      )}

      {lesson.kind === "document" && lesson.file && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-medium">{lesson.file.name}</div>
              <div className="text-xs text-ink-500">{fmtSize(lesson.file.size)}</div>
            </div>
            <a
              href={lesson.file.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl bg-ink-900 px-4 py-2 text-sm font-medium text-white hover:bg-ink-800"
            >
              Open
            </a>
          </div>
          <p className="mt-3 text-xs text-ink-500">This link works for 30 minutes. Reload the page for a new one.</p>
        </Card>
      )}

      {lesson.kind === "link" && lesson.url && (
        <Card>
          <a
            href={lesson.url}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all rounded-xl bg-ink-900 px-4 py-2 text-sm font-medium text-white hover:bg-ink-800"
          >
            Open link
          </a>
          <p className="mt-3 break-all text-xs text-ink-500">{lesson.url}</p>
        </Card>
      )}

      {!staff && lesson.kind !== "video" && !lesson.progress?.completed && (
        <ActionForm action={markLessonDoneAction} submitLabel="Mark as done" variant="plain" inline>
          <input type="hidden" name="id" value={lesson.id} />
        </ActionForm>
      )}

      {staff && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium uppercase tracking-[0.14em] text-ink-500">Student progress</h2>
          <Table head={["Roll no.", "Student", "Progress", "Status"]}>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-ink-500">
                  No students are enrolled in this batch.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.studentId}>
                <td className="px-4 py-3">{r.rollNo}</td>
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3">{Math.round(r.percent)}%</td>
                <td className="px-4 py-3">{r.completed ? <Badge tone="green">Done</Badge> : <Badge>{r.percent > 0 ? "In progress" : "Not started"}</Badge>}</td>
              </tr>
            ))}
          </Table>
        </section>
      )}
    </div>
  );
}
