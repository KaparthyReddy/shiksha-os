"use client";

import { useEffect, useState } from "react";

interface Model {
  configured: string;
  resolved: string | null;
}
interface Status {
  available: boolean;
  general: Model;
  questions: Model;
}

export default function AiStatusBanner({ need }: { need: "general" | "questions" }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    fetch("/api/ai/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (off) return;
        if (typeof d?.available === "boolean") setStatus(d as Status);
        else setFailed(true);
      })
      .catch(() => {
        if (!off) setFailed(true);
      });
    return () => {
      off = true;
    };
  }, []);

  const box = "rounded-xl bg-marigold-300/25 px-3 py-2 text-sm text-marigold-700";
  if (failed) return <p className={box}>Couldn&apos;t check the AI helper. Try reloading the page.</p>;
  if (!status) return null;

  const model = need === "questions" ? status.questions : status.general;
  if (!status.available) {
    return (
      <p className={box}>
        The AI helper isn&apos;t running. Open the Ollama app, or run <code className="font-mono">ollama serve</code> in a terminal, then reload this page.
      </p>
    );
  }
  if (!model.resolved) {
    return (
      <p className={box}>
        The AI model <b>{model.configured}</b> isn&apos;t installed. Run <code className="font-mono">ollama pull {model.configured}</code>, then reload this page.
      </p>
    );
  }
  return <p className="text-xs text-ink-500">Runs on the institute&apos;s own server with {model.resolved}. Nothing is sent to an outside service.</p>;
}
