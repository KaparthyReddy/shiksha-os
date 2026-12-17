"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [tenant, setTenant] = useState("demo-academy");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenant, email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(
          res.status === 429
            ? "Too many attempts. Wait a minute and try again."
            : (body?.error?.message ?? "Sign-in failed"),
        );
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "mt-1 w-full rounded-xl border border-ink-200 px-3 py-2 text-sm outline-none focus:border-aqua-400 focus:ring-4 focus:ring-aqua-300/30";

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        Institute
        <input className={input} value={tenant} onChange={(e) => setTenant(e.target.value)} autoComplete="organization" required />
      </label>
      <label className="block text-sm font-medium">
        Email
        <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input className={input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      </label>
      {error && <p className="rounded-xl bg-danger-600/10 px-3 py-2 text-sm text-danger-600">{error}</p>}
      <div className="text-right text-sm"><a href="/forgot-password" className="text-aqua-700 hover:underline">Forgot password?</a></div>
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-ink-900 px-4 py-2 text-sm font-medium text-white hover:bg-ink-800 disabled:opacity-60"
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
