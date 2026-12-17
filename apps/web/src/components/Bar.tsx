const FILL = {
  indigo: "aurora-fill",
  green: "bg-success-600",
  amber: "bg-marigold-400",
  red: "bg-danger-600",
} as const;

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
        <span className="truncate text-ink-800">{label}</span>
        <span className="shrink-0 tabular-nums text-ink-600">{text ?? `${Math.round(value * 10) / 10}`}</span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-ink-100">
        <div className={`h-2 rounded-full ${FILL[tone]}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
