import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createOpenAiCompatibleClient } from "@/lib/ai/openai-compatible";
import { toStrictJsonSchema } from "@/lib/ai/strict-schema";

// contracts/ai-interface.md: the request shape, strict-mode schema, error
// mapping, and that nothing from the request or response reaches the logs.

const schema = z.strictObject({
  name: z.string().max(10),
  items: z.array(z.string()).max(2),
  note: z.string().optional(),
  nested: z.strictObject({ rank: z.number().int().min(1) }),
});

const client = createOpenAiCompatibleClient({ baseUrl: "https://ai.example.test/v1", apiKey: "test-key-123", model: "test-model" });
const request = { name: "thing", system: "SYSTEM SECRET TEXT", user: "USER SECRET TEXT", schema, timeoutMs: 1_000 };

function reply(content: string, status = 200) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }], model: "test-model" }), { status });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("openai-compatible adapter", () => {
  it("sends a strict json_schema request with the key and low temperature", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(JSON.stringify({ name: "a", items: [], note: null, nested: { rank: 1 } })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await client.generateJson(request);
    expect(result).toEqual({ ok: true, data: { name: "a", items: [], nested: { rank: 1 } }, model: "test-model" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ai.example.test/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer test-key-123");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("test-model");
    expect(body.temperature).toBe(0.2);
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.name).toBe("thing");
    expect(body.messages).toEqual([
      { role: "system", content: "SYSTEM SECRET TEXT" },
      { role: "user", content: "USER SECRET TEXT" },
    ]);
  });

  it("asks gpt-oss models for low reasoning effort and no reasoning text, and other models for neither", async () => {
    const answer = () => reply(JSON.stringify({ name: "a", items: [], note: null, nested: { rank: 1 } }));
    const fetchMock = vi.fn().mockImplementation(async () => answer());
    vi.stubGlobal("fetch", fetchMock);
    const oss = createOpenAiCompatibleClient({ baseUrl: "https://ai.example.test/v1", apiKey: "k", model: "openai/gpt-oss-120b" });
    await oss.generateJson(request);
    const ossBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(ossBody.reasoning_effort).toBe("low");
    expect(ossBody.include_reasoning).toBe(false);
    await client.generateJson(request);
    const otherBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(otherBody).not.toHaveProperty("reasoning_effort");
    expect(otherBody).not.toHaveProperty("include_reasoning");
  });

  it("logs the provider's error code but never its message or generated text", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = { error: { type: "invalid_request_error", code: "json_validate_failed", message: "SECRET truncated", failed_generation: "SECRET OUTPUT" } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(error), { status: 400 })));
    expect(await client.generateJson(request)).toEqual({ ok: false, code: "INVALID_OUTPUT" });
    const logged = warn.mock.calls.map((call) => call.map(String).join(" ")).join(" ");
    expect(logged).toContain("json_validate_failed");
    expect(logged).toContain("400");
    expect(logged).not.toContain("SECRET");
  });

  it.each([
    [429, "QUOTA"],
    [500, "UNAVAILABLE"],
    [503, "UNAVAILABLE"],
  ])("maps HTTP %i to %s", async (status, code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));
    expect(await client.generateJson(request)).toEqual({ ok: false, code });
  });

  it("passes on how long a 429 asks to wait (retry-after, in seconds)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 429, headers: { "retry-after": "6.5" } })));
    expect(await client.generateJson(request)).toEqual({ ok: false, code: "QUOTA", retryAfterMs: 6_500 });
  });

  it("maps a network error to UNAVAILABLE", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await client.generateJson(request)).toEqual({ ok: false, code: "UNAVAILABLE" });
  });

  it("maps no answer within the timeout to TIMEOUT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })),
    );
    expect(await client.generateJson({ ...request, timeoutMs: 20 })).toEqual({ ok: false, code: "TIMEOUT" });
  });

  it("maps non-JSON content to INVALID_OUTPUT", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply("not json at all")));
    expect(await client.generateJson(request)).toEqual({ ok: false, code: "INVALID_OUTPUT" });
  });

  it("maps a response that breaks a Zod limit to INVALID_OUTPUT", async () => {
    const tooMany = JSON.stringify({ name: "a", items: ["1", "2", "3"], note: null, nested: { rank: 1 } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(tooMany)));
    expect(await client.generateJson(request)).toEqual({ ok: false, code: "INVALID_OUTPUT" });
  });

  it("never logs the prompt or the response", async () => {
    const logged: unknown[] = [];
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(...args));
    }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply("RESPONSE SECRET TEXT", 500)));
    await client.generateJson(request);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply("RESPONSE SECRET TEXT")));
    await client.generateJson(request);
    const text = JSON.stringify(logged);
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("test-key-123");
  });
});

describe("strict-mode JSON schema", () => {
  const keywords = ["maxLength", "minLength", "maxItems", "minItems", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum"];

  function walk(node: unknown, visit: (obj: Record<string, unknown>) => void) {
    if (Array.isArray(node)) node.forEach((child) => walk(child, visit));
    else if (node && typeof node === "object") {
      visit(node as Record<string, unknown>);
      Object.values(node).forEach((child) => walk(child, visit));
    }
  }

  it("drops length and count keywords, closes objects and requires every property", () => {
    const json = toStrictJsonSchema(schema);
    walk(json, (obj) => {
      for (const keyword of keywords) expect(obj).not.toHaveProperty(keyword);
      if (obj.type === "object") {
        expect(obj.additionalProperties).toBe(false);
        expect(new Set(obj.required as string[])).toEqual(new Set(Object.keys(obj.properties as object)));
      }
    });
  });

  it("makes optional properties nullable", () => {
    const json = toStrictJsonSchema(schema) as { properties: { note: { anyOf?: unknown[]; type?: unknown } } };
    expect(JSON.stringify(json.properties.note)).toContain("null");
  });
});

// Feature 004 (contracts/job-review.md): the model override and the fake
// adapter's job_review answers.
describe("getAiClient model override", () => {
  it("uses the given model instead of AI_MODEL, with the same provider", async () => {
    vi.stubEnv("AI_PROVIDER", "fake");
    vi.stubEnv("AI_MODEL", "tailor-model");
    const { getAiClient } = await import("@/lib/ai");
    expect((await getAiClient()).model).toBe("tailor-model");
    expect((await getAiClient({ model: "review-model" })).model).toBe("review-model");
    vi.unstubAllEnvs();
  });
});

describe("fake adapter job_review", () => {
  const reviewRequest = (candidates: { ref: string; description: string }[], extra = "") => ({
    name: "job_review",
    system: "x",
    user: `<profile>\n{"skills":[{"ref":"s1","name":"TypeScript"}]}${extra}\n</profile>\n<candidates>\n${JSON.stringify(candidates)}\n</candidates>`,
    schema: z.strictObject({
      reviews: z.array(
        z.strictObject({ ref: z.string(), keep: z.boolean(), fit: z.number(), matches: z.array(z.string()), gaps: z.array(z.string()), reason: z.string() }),
      ),
    }),
    timeoutMs: 1_000,
  });

  it("keeps every candidate except FAKE_REVIEW: reject, with FAKE_FIT or 6 and match s1", async () => {
    const { createFakeClient } = await import("@/lib/ai/fake");
    const result = await createFakeClient("fake-model").generateJson(
      reviewRequest([
        { ref: "j1", description: "FAKE_FIT: 8\nGood job." },
        { ref: "j2", description: "FAKE_REVIEW: reject\nBad job." },
        { ref: "j3", description: "Plain job." },
      ]),
    );
    if (!result.ok) throw new Error(result.code);
    expect(result.data.reviews.map((r) => [r.ref, r.keep, r.fit])).toEqual([
      ["j1", true, 8],
      ["j2", false, 6],
      ["j3", true, 6],
    ]);
    expect(result.data.reviews[0].matches).toEqual(["s1"]);
  });

  it("keeps the FAKE_SCENARIO meaning anywhere in the request", async () => {
    const { createFakeClient } = await import("@/lib/ai/fake");
    const result = await createFakeClient("fake-model").generateJson(reviewRequest([{ ref: "j1", description: "FAKE_SCENARIO: quota" }]));
    expect(result).toEqual({ ok: false, code: "QUOTA" });
  });
});
