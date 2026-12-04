export type RangeResult = { start: number; end: number } | "invalid" | null;

/**
 * Parses a single "Range: bytes=..." header. null means "serve the whole file" (no header, or a kind of
 * range we don't support). "invalid" means 416 Range Not Satisfiable.
 */
export function parseRange(header: string | undefined, size: number): RangeResult {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const a = m[1]!;
  const b = m[2]!;
  if (a === "" && b === "") return "invalid";

  let start: number;
  let end: number;
  if (a === "") {
    const n = Number(b);
    if (n === 0) return "invalid";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(a);
    end = b === "" ? size - 1 : Math.min(Number(b), size - 1);
  }
  if (start >= size || start > end) return "invalid";
  return { start, end };
}
