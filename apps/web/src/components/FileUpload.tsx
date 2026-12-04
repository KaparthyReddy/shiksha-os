"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { fmtSize } from "@/lib/format";

interface Uploaded {
  id: string;
  name: string;
  size: number;
}
interface Sent {
  status: number;
  body: { id?: string; name?: string; size?: number; error?: { message?: string } } | null;
}

function send(file: File, onProgress: (pct: number) => void): Promise<Sent> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: Sent["body"] = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      resolve({ status: xhr.status, body });
    };
    xhr.onerror = () => resolve({ status: 0, body: null });
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

/**
 * Uploads a file straight away and puts its id in a hidden field, so the surrounding form only
 * ever submits a small id. The file input itself has no name, so its bytes are never part of the form.
 */
export default function FileUpload({
  name,
  label,
  accept,
  maxMb = 100,
  hint,
}: {
  name: string;
  label: string;
  accept?: string;
  maxMb?: number;
  hint?: string;
}) {
  const hidden = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState<Uploaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Clear when the surrounding form resets after a successful save.
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form) return;
    const onReset = () => {
      setDone(null);
      setError(null);
      setProgress(0);
      setBusy(false);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > maxMb * 1024 * 1024) {
      setError(`That file is larger than ${maxMb} MB.`);
      input.value = "";
      return;
    }
    setBusy(true);
    setError(null);
    setDone(null);
    setProgress(0);

    let r = await send(file, setProgress);
    if (r.status === 401) {
      await fetch("/api/ping", { cache: "no-store" }).catch(() => null);
      r = await send(file, setProgress);
    }
    setBusy(false);

    if (r.status === 201 && r.body?.id) {
      setDone({ id: r.body.id, name: r.body.name ?? file.name, size: r.body.size ?? file.size });
    } else {
      setError(r.status === 0 ? "Upload failed. Check your connection." : (r.body?.error?.message ?? "Upload failed."));
      input.value = "";
    }
  }

  return (
    <div className="block text-sm font-medium">
      {label}
      <input type="file" accept={accept} onChange={(e) => void onChange(e)} className="mt-1 block w-full text-sm font-normal" />
      <input ref={hidden} type="hidden" name={name} value={done?.id ?? ""} />
      {busy && (
        <div className="mt-2">
          <div className="h-1.5 rounded bg-slate-100">
            <div className="h-1.5 rounded bg-indigo-500" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-1 text-xs font-normal text-slate-500">Uploading… {progress}%. Wait for it to finish before saving.</div>
        </div>
      )}
      {done && (
        <div className="mt-1 text-xs font-normal text-emerald-700">
          ✓ {done.name} ({fmtSize(done.size)}) is ready.
        </div>
      )}
      {error && <div className="mt-1 text-xs font-normal text-red-600">{error}</div>}
      {hint && !done && !busy && !error && <div className="mt-1 text-xs font-normal text-slate-500">{hint}</div>}
    </div>
  );
}
