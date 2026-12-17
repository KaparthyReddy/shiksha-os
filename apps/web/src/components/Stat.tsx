export default function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">{label}</div>
      <div className="font-display mt-2 text-4xl font-semibold tabular-nums text-ink-950">{value}</div>
      {hint && <div className="mt-1 text-xs text-ink-500">{hint}</div>}
    </div>
  );
}
