import { seededShuffle } from "@shiksha/exam-engine";

export interface Draft {
  body: string;
  options: string[];
  correctIndex: number;
  explanation: string | null;
}

const LETTERS = "ABCD";
// After shuffling, "all of the above" would point at the wrong options, so these are refused.
const POSITIONAL = /^(all|none|both)\s+of\s+the\s+(above|these)\b/i;

const clean = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const stripLabel = (s: string) => s.replace(/^\(?[A-Da-d][).:]\s+/, "");

function extractJson(raw: string): unknown {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const attempts = [text];
  const o1 = text.indexOf("{");
  const o2 = text.lastIndexOf("}");
  if (o1 >= 0 && o2 > o1) attempts.push(text.slice(o1, o2 + 1));
  const a1 = text.indexOf("[");
  const a2 = text.lastIndexOf("]");
  if (a1 >= 0 && a2 > a1) attempts.push(text.slice(a1, a2 + 1));
  for (const t of attempts) {
    try {
      return JSON.parse(t);
    } catch {
      /* try the next shape */
    }
  }
  return null;
}

function toDraft(item: unknown): Draft | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;

  const body = clean(o.question ?? o.body ?? o.q);
  if (body.length < 8 || body.length > 1000) return null;

  if (!Array.isArray(o.options) || o.options.length !== 4) return null;
  const options = o.options.map((x) => stripLabel(clean(typeof x === "object" && x !== null ? (x as { text?: unknown }).text : x)));
  if (options.some((x) => x.length === 0 || x.length > 300 || POSITIONAL.test(x))) return null;
  if (new Set(options.map((x) => x.toLowerCase())).size !== 4) return null;

  let idx: number | undefined;
  const raw = o.correct_index ?? o.correctIndex;
  if (typeof raw === "number") {
    idx = raw;
  } else if (typeof o.answer === "string") {
    const a = clean(o.answer);
    const letter = /^\(?([A-Da-d])\)?[.:]?$/.exec(a);
    if (letter) idx = LETTERS.indexOf(letter[1]!.toUpperCase());
    else {
      const m = options.findIndex((x) => x.toLowerCase() === stripLabel(a).toLowerCase());
      if (m >= 0) idx = m;
    }
  }
  if (idx === undefined || !Number.isInteger(idx) || idx < 0 || idx > 3) return null;

  return { body, options, correctIndex: idx, explanation: clean(o.explanation).slice(0, 500) || null };
}

/** Turns the model's raw reply into clean drafts, dropping anything malformed or duplicated. */
export function parseDrafts(raw: string, max = 10): { drafts: Draft[]; dropped: number } {
  const root = extractJson(raw) as unknown;
  const list: unknown[] = Array.isArray(root)
    ? root
    : root && typeof root === "object" && Array.isArray((root as { questions?: unknown }).questions)
      ? (root as { questions: unknown[] }).questions
      : [];

  const seen = new Set<string>();
  const drafts: Draft[] = [];
  let dropped = 0;
  for (const item of list) {
    const d = toDraft(item);
    const key = d ? d.body.toLowerCase().replace(/\s+/g, " ") : "";
    if (!d || seen.has(key)) {
      dropped++;
      continue;
    }
    seen.add(key);
    drafts.push(d);
    if (drafts.length >= max) break;
  }
  return { drafts, dropped };
}

/** Models like to put the right answer first. Shuffling the options (and tracking where it went) removes that tell. */
export function shuffleDraft(d: Draft, seed: number): Draft {
  const order = seededShuffle([0, 1, 2, 3], seed);
  return { ...d, options: order.map((i) => d.options[i]!), correctIndex: order.indexOf(d.correctIndex) };
}

/** Plain text, at most `max` characters, cut at a sentence end where possible. */
export function clampRemark(text: string, max = 300): string {
  const t = text
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .trim();
  if (t.length <= max) return t;

  const cut = t.slice(0, max);
  let last = -1;
  for (const m of cut.matchAll(/[.!?](?=\s|$)/g)) last = m.index!;
  if (last >= max * 0.5) return cut.slice(0, last + 1);

  const sp = cut.lastIndexOf(" ");
  const base = sp > 0 ? cut.slice(0, sp) : cut.slice(0, max - 1);
  return base.replace(/[,;:\s]+$/, "") + ".";
}

/** Light tidy for chat answers: no markdown headings or bold markers, since the page shows plain text. */
export function cleanAnswer(text: string, max = 4000): string {
  return text
    .replace(/\*\*/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}
