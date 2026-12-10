"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { inputClass } from "@/components/ui";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

export default function DoubtSolver() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const b = box.current;
    if (b) b.scrollTop = b.scrollHeight;
  }, [messages, busy]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const text = draft.trim().slice(0, 2000);
    if (!text || busy) return;

    setError(null);
    const before = messages;
    const next: Msg[] = [...before, { role: "user", content: text }];
    setMessages(next);
    setDraft("");
    setBusy(true);

    // Only the recent turns go along, starting from a student message.
    let history = next.slice(-5).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));
    while (history.length > 1 && history[0]!.role !== "user") history = history.slice(1);

    try {
      const res = await fetch("/api/ai/doubt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subject: subject.trim() || undefined, messages: history }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? "Couldn't get an answer.");
        setMessages(before);
        setDraft(text);
        return;
      }
      setMessages([...next, { role: "assistant", content: String(data.answer) }]);
    } catch {
      setError("Couldn't reach the server.");
      setMessages(before);
      setDraft(text);
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-medium">
          Subject (optional)
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={80} placeholder="Physics" className={`${inputClass} w-48`} />
        </label>
        {messages.length > 0 && (
          <button
            onClick={() => {
              setMessages([]);
              setError(null);
            }}
            className="mt-5 rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-100"
          >
            Start a new conversation
          </button>
        )}
      </div>

      <div ref={box} className="h-[26rem] space-y-3 overflow-auto rounded-xl border border-slate-200 bg-white p-4">
        {messages.length === 0 && <p className="text-sm text-slate-500">Ask anything you&apos;re stuck on. For example: &quot;Why does a heavier ball fall as fast as a light one?&quot;</p>}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            <div className={`inline-block max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-left text-sm ${m.role === "user" ? "bg-indigo-50" : "bg-slate-100"}`}>
              {m.content}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-slate-500">Thinking… this can take a little while.</p>}
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <form onSubmit={(e) => void send(e)} className="flex gap-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          rows={2}
          maxLength={2000}
          placeholder="Type your question. Press Enter to send, Shift+Enter for a new line."
          className={`${inputClass} !mt-0`}
        />
        <button disabled={busy || !draft.trim()} className="shrink-0 rounded-lg bg-indigo-600 px-5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
          Ask
        </button>
      </form>
      <p className="text-xs text-slate-500">
        The AI can make mistakes, especially in maths. Check important answers with your teacher. Your questions are not saved.
      </p>
    </div>
  );
}
