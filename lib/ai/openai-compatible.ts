import "server-only";
import { z } from "zod";
import { dropNulls, toStrictJsonSchema } from "./strict-schema";
import type { AiClient, AiFailureCode, AiRequest, AiResult } from "./types";

// One adapter for any OpenAI-compatible chat-completions API (Groq and most
// others), using fetch only (research.md §R2). Logs hold a failure code and
// HTTP status, never the request or the response (Principle V).

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

const responseSchema = z.object({
  model: z.string().optional(),
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

/** Logs a failure as plain text: our code, the HTTP status and the provider's error code, never any content. */
function failure(code: AiFailureCode, status?: number, providerCode?: string, retryAfterMs?: number): { ok: false; code: AiFailureCode; retryAfterMs?: number } {
  console.warn(
    `ai request failed: ${code}${status ? ` (HTTP ${status})` : ""}${providerCode ? ` [${providerCode}]` : ""}${retryAfterMs !== undefined ? ` retry after ${retryAfterMs} ms` : ""}`,
  );
  return retryAfterMs === undefined ? { ok: false, code } : { ok: false, code, retryAfterMs };
}

/** The wait a 429 asks for: `retry-after` in seconds (Groq sends it for per-minute limits). */
export function retryAfterMs(headers: Headers): number | undefined {
  const seconds = Number(headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1000) : undefined;
}

const errorSchema = z.object({ error: z.object({ code: z.string().optional() }).optional() });

/** The provider's error code (e.g. "json_validate_failed"), if the body has one. Nothing else is read. */
async function providerCode(response: Response): Promise<string | undefined> {
  try {
    const parsed = errorSchema.safeParse(await response.json());
    return parsed.success ? parsed.data.error?.code?.replace(/[^a-z0-9_]/gi, "").slice(0, 40) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * gpt-oss models reason before answering, and on Groq's free tier the
 * reasoning and the answer share the per-minute token budget. Low effort and
 * no reasoning text leave room for the whole JSON answer (a long job
 * description otherwise cut it off).
 */
function modelOptions(model: string): Record<string, unknown> {
  return model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {};
}

/** Strict modes send null for an optional field; accept that as absent. */
function parseOutput<T>(schema: z.ZodType<T>, value: unknown): z.ZodSafeParseResult<T> {
  const direct = schema.safeParse(value);
  return direct.success ? direct : schema.safeParse(dropNulls(value));
}

export function createOpenAiCompatibleClient(config: { baseUrl: string; apiKey: string; model: string }): AiClient {
  return {
    async generateJson<T>(request: AiRequest<T>): Promise<AiResult<T>> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), request.timeoutMs);
      let response: Response;
      try {
        response = await fetch(`${config.baseUrl}/chat/completions`, {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
          body: JSON.stringify({
            model: config.model,
            temperature: 0.2,
            ...modelOptions(config.model),
            messages: [
              { role: "system", content: request.system },
              { role: "user", content: request.user },
            ],
            response_format: {
              type: "json_schema",
              json_schema: { name: request.name, strict: true, schema: toStrictJsonSchema(request.schema) },
            },
          }),
        });
      } catch {
        clearTimeout(timer);
        return controller.signal.aborted ? failure("TIMEOUT") : failure("UNAVAILABLE");
      }

      try {
        if (response.status === 429) return failure("QUOTA", 429, await providerCode(response), retryAfterMs(response.headers));
        if (!response.ok) {
          return failure(response.status === 400 ? "INVALID_OUTPUT" : "UNAVAILABLE", response.status, await providerCode(response));
        }

        const envelope = responseSchema.safeParse(await response.json());
        const content = envelope.success ? envelope.data.choices[0].message.content : null;
        if (!content) return failure("INVALID_OUTPUT", response.status);

        let json: unknown;
        try {
          json = JSON.parse(content);
        } catch {
          return failure("INVALID_OUTPUT", response.status);
        }
        const parsed = parseOutput(request.schema, json);
        if (!parsed.success) return failure("INVALID_OUTPUT", response.status);
        return { ok: true, data: parsed.data, model: envelope.data?.model ?? config.model };
      } catch {
        return controller.signal.aborted ? failure("TIMEOUT") : failure("UNAVAILABLE", response.status);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
