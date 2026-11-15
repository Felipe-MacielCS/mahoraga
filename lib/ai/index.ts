import "server-only";
import { aiEnv } from "@/lib/env.server";
import { createOpenAiCompatibleClient, GROQ_BASE_URL } from "./openai-compatible";
import type { AiClient } from "./types";

// Picks the adapter from AI_PROVIDER (research.md §R2). The only way feature
// code reaches an AI provider; see tests/unit/ai-boundary.test.ts.

export type { AiClient, AiFailureCode, AiResult } from "./types";

/**
 * The configured client. `model` replaces AI_MODEL for this client only
 * (feature 004's job review runs on JOBS_AI_MODEL, with its own free quota);
 * the provider and key stay the same.
 */
export async function getAiClient(options: { model?: string } = {}): Promise<{ client: AiClient; model: string }> {
  const env = aiEnv();
  const model = options.model ?? env.AI_MODEL;
  if (env.AI_PROVIDER === "groq") {
    return {
      client: createOpenAiCompatibleClient({ baseUrl: GROQ_BASE_URL, apiKey: env.AI_API_KEY, model }),
      model,
    };
  }
  // Loaded only when chosen, so its production guard never runs for groq.
  const { createFakeClient } = await import("./fake");
  return { client: createFakeClient(model), model };
}

/** The model name to record before a call is made (generation events). */
export function configuredModel(): string {
  return aiEnv().AI_MODEL;
}
