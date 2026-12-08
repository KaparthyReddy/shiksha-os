const FILL = { indigo: "bg-indigo-500", green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-red-500" } as const;

/** A labelled horizontal bar. The number shown is the real value even when it is negative; the bar just stops at zero. */
export default function Bar({
  label,
  value,
  max = 100,
  text,
  tone = "indigo",
}: {
  label: string;
  value: number;
  max?: number;
  text?: string;
  tone?: keyof typeof FILL;
}) {
  const width = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span className="truncate">{label}</span>
        <span className="shrink-0 text-slate-600">{text ?? `${Math.round(value * 10) / 10}`}</span>
      </div>
      <div className="mt-1 h-2 rounded bg-slate-100">
        <div className={`h-2 rounded ${FILL[tone]}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
