import { AppError } from "../../core/errors";
import { GateFull, createGate } from "./gate";
import { resolveModel } from "./models";

export interface OllamaConfig {
  url: string;
  model: string;
  questionModel: string;
  timeoutMs: number;
}
export interface ChatInput {
  purpose: "general" | "questions";
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
}

const unavailable = () =>
  new AppError(503, "ai_unavailable", "The AI helper isn't running. Open the Ollama app (or run `ollama serve`) and try again.");
const missing = (model: string) =>
  new AppError(503, "ai_model_missing", `The AI model "${model}" isn't installed. Run: ollama pull ${model}`);
const isTimeout = (e: unknown) => e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");

export function makeOllama(cfg: OllamaConfig) {
  const base = cfg.url.replace(/\/$/, "");
  // Only two requests talk to the model at once. A laptop can't do more, so the rest wait or are told to retry.
  const gate = createGate(2, 4);
  let cache: { at: number; names: string[] } | null = null;

  async function installed(force = false): Promise<string[] | null> {
    if (!force && cache && Date.now() - cache.at < 20_000) return cache.names;
    try {
      const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return null;
      const data = (await res.json()) as { models?: { name?: unknown }[] };
      const names = (data.models ?? []).flatMap((m) => (typeof m.name === "string" ? [m.name] : []));
      cache = { at: Date.now(), names };
      return names;
    } catch {
      return null;
    }
  }

  async function call(model: string, i: ChatInput): Promise<string> {
    let res: Response;
    try {
      res = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          keep_alive: "10m",
          ...(i.json ? { format: "json" } : {}),
          options: { temperature: i.temperature ?? 0.4, num_predict: i.maxTokens ?? 600 },
          messages: [{ role: "system", content: i.system }, ...i.messages],
        }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
    } catch (e) {
      if (isTimeout(e)) throw new AppError(504, "ai_timeout", "The AI helper took too long to answer. Try again, or ask for fewer items.");
      throw unavailable();
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let msg = text;
      try {
        msg = String((JSON.parse(text) as { error?: unknown }).error ?? "");
      } catch {
        /* keep the raw text */
      }
      if (/not found/i.test(msg)) {
        cache = null;
        throw missing(model);
      }
      throw new AppError(502, "ai_error", "The AI helper returned an error. Check that Ollama is healthy and try again.");
    }

    let content: unknown;
    try {
      content = ((await res.json()) as { message?: { content?: unknown } }).message?.content;
    } catch (e) {
      if (isTimeout(e)) throw new AppError(504, "ai_timeout", "The AI helper took too long to answer. Try again, or ask for fewer items.");
      throw new AppError(502, "ai_error", "The AI helper's reply couldn't be read. Try again.");
    }
    if (typeof content !== "string" || content.trim() === "") {
      throw new AppError(502, "ai_error", "The AI helper returned an empty answer. Try again.");
    }
    return content;
  }

  return {
    async status() {
      const names = await installed(true);
      return {
        available: names !== null,
        general: { configured: cfg.model, resolved: names ? resolveModel(cfg.model, names) : null },
        questions: { configured: cfg.questionModel, resolved: names ? resolveModel(cfg.questionModel, names) : null },
      };
    },

    async chat(i: ChatInput): Promise<{ text: string; model: string }> {
      const names = await installed();
      if (names === null) throw unavailable();
      const configured = i.purpose === "questions" ? cfg.questionModel : cfg.model;
      const model = resolveModel(configured, names);
      if (!model) throw missing(configured);
      try {
        return { text: await gate.run(() => call(model, i)), model };
      } catch (e) {
        if (e instanceof GateFull) throw new AppError(503, "ai_busy", "The AI helper is busy with other requests. Try again in a moment.");
        throw e;
      }
    },
  };
}

export type Ollama = ReturnType<typeof makeOllama>;
