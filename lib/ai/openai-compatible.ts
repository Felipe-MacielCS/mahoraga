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

function failure(code: AiFailureCode, status?: number): { ok: false; code: AiFailureCode } {
  console.warn("ai request failed", { code, status });
  return { ok: false, code };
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
        if (response.status === 429) return failure("QUOTA", 429);
        if (!response.ok) return failure(response.status === 400 ? "INVALID_OUTPUT" : "UNAVAILABLE", response.status);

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
