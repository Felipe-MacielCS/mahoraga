import "server-only";
import { z } from "zod";
import { parseEnv } from "./env";

// Server-only secrets. `server-only` makes importing this from a client
// component a build error, so these values never reach the browser.
// (SUPABASE_SERVICE_ROLE_KEY is used only by the test suites, not the app.)
const serverSchema = z.object({
  DATABASE_URL: z.url(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cachedServerEnv: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cachedServerEnv ??= parseEnv(serverSchema, {
    DATABASE_URL: process.env.DATABASE_URL,
  });
  return cachedServerEnv;
}

// The AI provider (feature 003, research.md §R2). Parsed separately and only
// when an AI call is made, so pages and tests that never call the AI don't
// need these set. `fake` is the scripted adapter used by every test suite.
const aiSchema = z.discriminatedUnion("AI_PROVIDER", [
  z.object({ AI_PROVIDER: z.literal("groq"), AI_MODEL: z.string().min(1), AI_API_KEY: z.string().min(1) }),
  z.object({ AI_PROVIDER: z.literal("fake"), AI_MODEL: z.string().min(1).default("fake-model") }),
]);

export type AiEnv = z.infer<typeof aiSchema>;

let cachedAiEnv: AiEnv | undefined;

export function aiEnv(): AiEnv {
  cachedAiEnv ??= parseEnv(aiSchema, {
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_MODEL: process.env.AI_MODEL,
    AI_API_KEY: process.env.AI_API_KEY,
  });
  return cachedAiEnv;
}
