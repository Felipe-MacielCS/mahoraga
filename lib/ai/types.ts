import type { z } from "zod";

// The shared AI interface (Principle IV, contracts/ai-interface.md). Feature
// code calls getAiClient() from lib/ai and never a provider directly.

export type AiFailureCode = "UNAVAILABLE" | "TIMEOUT" | "QUOTA" | "INVALID_OUTPUT";

export type AiResult<T> =
  | { ok: true; data: T; model: string }
  /** `retryAfterMs`: on QUOTA, how long the provider asked to wait, when it said (a per-minute limit). */
  | { ok: false; code: AiFailureCode; retryAfterMs?: number };

export type AiRequest<T> = {
  /** Schema name sent to the provider, e.g. "tailored_resume". */
  name: string;
  system: string;
  user: string;
  /** Sent as a strict JSON schema; the response is parsed with it. */
  schema: z.ZodType<T>;
  timeoutMs: number;
};

export interface AiClient {
  generateJson<T>(request: AiRequest<T>): Promise<AiResult<T>>;
}
