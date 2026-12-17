"use client";

import { useState } from "react";
import { Card, inputClass } from "@/components/ui";

export default function ReportCardCard({ studentId }: { studentId: string }) {
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function suggest() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/remark", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? "Couldn't write a remark.");
        return;
      }
      setRemark(String(data.remark).slice(0, 300));
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Report card">
      <form action="/api/report-card" method="get" target="_blank" className="space-y-3">
        <input type="hidden" name="studentId" value={studentId} />
        <label className="block text-sm font-medium">
          Teacher&apos;s remark (optional)
          <textarea name="remark" maxLength={300} rows={3} value={remark} onChange={(e) => setRemark(e.target.value)} className={inputClass} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button className="rounded-xl bg-ink-900 px-4 py-2 text-sm font-medium text-white hover:bg-ink-800">Download PDF</button>
          <button
            type="button"
            onClick={() => void suggest()}
            disabled={busy}
            className="rounded-xl border border-ink-200 px-4 py-2 text-sm hover:bg-white/70 disabled:opacity-60"
          >
            {busy ? "Writing…" : "Suggest a remark (AI)"}
          </button>
        </div>
        {error && <p className="rounded-xl bg-danger-600/10 px-3 py-2 text-sm text-danger-600">{error}</p>}
      </form>
      <p className="mt-2 text-xs text-ink-500">
        Includes released exam results, subject-wise marks and attendance. A suggested remark is only a starting point: read it and edit it before downloading.
      </p>
    </Card>
  );
}
