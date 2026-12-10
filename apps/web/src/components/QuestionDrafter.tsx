"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { acceptDraftsAction } from "@/app/staff/ai-actions";
import { Card, inputClass } from "@/components/ui";
import { idle } from "@/lib/form";

interface Draft {
  key: number;
  body: string;
  options: string[];
  correctIndex: number;
  explanation: string | null;
  keep: boolean;
}

export default function QuestionDrafter() {
  const [state, formAction, saving] = useActionState(acceptDraftsAction, idle);
  const [, startTransition] = useTransition();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [meta, setMeta] = useState({ subject: "", topic: "" });
  const [marks, setMarks] = useState("4");
  const [negative, setNegative] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const nextKey = useRef(1);

  // Once the kept drafts are saved they leave the list; the ones the teacher didn't keep stay.
  useEffect(() => {
    if (state.status === "success") setDrafts((d) => d.filter((x) => !x.keep));
  }, [state]);

  async function generate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const subject = String(fd.get("subject") ?? "").trim();
    const topic = String(fd.get("topic") ?? "").trim();
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch("/api/ai/drafts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          subject,
          topic,
          level: String(fd.get("level") ?? "").trim() || undefined,
          count: Number(fd.get("count") ?? 5),
          difficulty: String(fd.get("difficulty") ?? "medium"),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? "Couldn't generate drafts.");
        return;
      }
      setMeta({ subject, topic });
      const fresh: Draft[] = (data.drafts as Omit<Draft, "key" | "keep">[]).map((d) => ({ ...d, key: nextKey.current++, keep: true }));
      setDrafts((old) => [...old, ...fresh]);
      if (data.dropped > 0) setNote(`${data.dropped} draft(s) were thrown away because they were malformed or duplicated.`);
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const patch = (key: number, change: Partial<Draft>) => setDrafts((d) => d.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const setOption = (key: number, i: number, text: string) =>
    setDrafts((d) => d.map((x) => (x.key === key ? { ...x, options: x.options.map((o, j) => (j === i ? text : o)) } : x)));

  function save() {
    const kept = drafts.filter((d) => d.keep);
    if (kept.length === 0) {
      setError("Tick at least one question to keep.");
      return;
    }
    setError(null);
    const fd = new FormData();
    fd.set(
      "payload",
      JSON.stringify({
        subject: meta.subject,
        topic: meta.topic,
        marks: Number(marks),
        negativeMarks: Number(negative),
        drafts: kept.map((d) => ({ body: d.body, options: d.options, correctIndex: d.correctIndex })),
      }),
    );
    startTransition(() => {
      formAction(fd);
    });
  }

  const err = state.status === "error" ? state : null;
  const lines = err?.fieldErrors ? Object.entries(err.fieldErrors).flatMap(([k, v]) => v.map((m) => `${k}: ${m}`)) : [];

  return (
    <div className="space-y-6">
      <Card title="What should the questions cover?">
        <form onSubmit={(e) => void generate(e)} className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Subject
            <input name="subject" required maxLength={80} placeholder="Physics" className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Topic
            <input name="topic" required minLength={2} maxLength={200} placeholder="Newton's laws of motion" className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Preparing for (optional)
            <input name="level" maxLength={80} placeholder="NEET, Class 11, ..." className={inputClass} />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm font-medium">
              How many
              <input name="count" type="number" min={1} max={8} defaultValue={5} className={inputClass} />
            </label>
            <label className="block text-sm font-medium">
              Difficulty
              <select name="difficulty" defaultValue="medium" className={inputClass}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
          </div>
          <div className="sm:col-span-2">
            <button
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? "Generating…" : "Generate drafts"}
            </button>
            {busy && <span className="ml-3 text-sm text-slate-500">This can take a minute or two on a laptop.</span>}
          </div>
        </form>
      </Card>

      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {note && <div className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{note}</div>}
      {state.status === "success" && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</div>}

      {drafts.length > 0 && (
        <section className="space-y-4">
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <b>The AI can be wrong.</b> Check every question and its marked answer before saving. Edit anything you like. Untick a question to leave it out.
          </div>

          {drafts.map((d, n) => (
            <Card key={d.key}>
              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={d.keep} onChange={(e) => patch(d.key, { keep: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
                  Keep question {n + 1}
                </label>
              </div>
              <textarea
                value={d.body}
                onChange={(e) => patch(d.key, { body: e.target.value })}
                rows={3}
                maxLength={1000}
                aria-label={`Question ${n + 1}`}
                className={inputClass}
              />
              <div className="mt-3 space-y-2">
                {d.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct-${d.key}`}
                      checked={d.correctIndex === i}
                      onChange={() => patch(d.key, { correctIndex: i })}
                      aria-label={`Option ${"ABCD".charAt(i)} is correct`}
                      className="h-5 w-5 shrink-0 accent-indigo-600"
                    />
                    <span className="w-5 text-sm font-medium text-slate-500">{"ABCD".charAt(i)}.</span>
                    <input value={o} onChange={(e) => setOption(d.key, i, e.target.value)} maxLength={300} className={`${inputClass} !mt-0`} />
                  </div>
                ))}
              </div>
              {d.explanation && <p className="mt-3 text-xs text-slate-500">The model&apos;s explanation (not saved): {d.explanation}</p>}
            </Card>
          ))}

          <Card title="Save the kept questions">
            <div className="flex flex-wrap items-end gap-4">
              <label className="block text-sm font-medium">
                Marks
                <input type="number" step="any" min="0" value={marks} onChange={(e) => setMarks(e.target.value)} className={`${inputClass} w-28`} />
              </label>
              <label className="block text-sm font-medium">
                Negative marks
                <input type="number" step="any" min="0" value={negative} onChange={(e) => setNegative(e.target.value)} className={`${inputClass} w-28`} />
              </label>
              <button
                onClick={save}
                disabled={saving}
                className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save to the question bank"}
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              They are saved as ordinary single-answer questions under the subject &quot;{meta.subject}&quot;. All the kept ones are saved together, or none are.
            </p>
            {err && (
              <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                <div>{err.message}</div>
                {lines.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-xs">
                    {lines.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
