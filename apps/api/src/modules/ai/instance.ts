import { env } from "../../env";
import { makeOllama } from "./ollama";

export const ollama = makeOllama({
  url: env.OLLAMA_URL,
  model: env.OLLAMA_MODEL,
  questionModel: env.OLLAMA_QUESTION_MODEL,
  timeoutMs: env.OLLAMA_TIMEOUT_MS,
});
