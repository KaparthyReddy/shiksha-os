import { z } from "zod";

const DEV_LIVEKIT_SECRET = "secretsecretsecretsecretsecretsecret";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().default(4000),
  API_HOST: z.string().optional(),
  DATABASE_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 chars"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 chars"),
  WEB_URL: z.string().url().default("http://localhost:3000"),
  APP_TIMEZONE: z.string().default("Asia/Kolkata"),
  LIVEKIT_URL: z.string().default("ws://localhost:7880"),
  LIVEKIT_API_KEY: z.string().default("devkey"),
  LIVEKIT_API_SECRET: z.string().min(32).default(DEV_LIVEKIT_SECRET),
  STORAGE_LOCAL_DIR: z.string().default("./storage"),
  MAX_UPLOAD_MB: z.coerce.number().min(1).max(5000).default(100),
  PUBLIC_API_URL: z.string().url().optional(),
  OLLAMA_URL: z.string().url().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().min(1).default("llama3.2:3b"),
  OLLAMA_QUESTION_MODEL: z.string().min(1).default("qwen2.5:7b-instruct"),
  OLLAMA_TIMEOUT_MS: z.coerce.number().min(5000).max(900000).default(180000),
});

const parsed = schema.parse(process.env);

export const env = {
  ...parsed,
  PUBLIC_API_URL: parsed.PUBLIC_API_URL ?? `http://localhost:${parsed.API_PORT}`,
};

if (env.NODE_ENV === "production" && env.LIVEKIT_API_SECRET === DEV_LIVEKIT_SECRET) {
  throw new Error("Set LIVEKIT_API_SECRET to your own value in production.");
}
