# Contract: Shared AI Interface and Model I/O

## Interface (`lib/ai/types.ts`)

The only way feature code reaches an AI provider (Principle IV). An ESLint `no-restricted-imports` rule and a unit test forbid provider URLs and SDKs outside `lib/ai/`.

```ts
type AiFailureCode = "UNAVAILABLE" | "TIMEOUT" | "QUOTA" | "INVALID_OUTPUT";

type AiResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; code: AiFailureCode };

interface AiClient {
  generateJson<T>(request: {
    name: string;              // schema name sent to the provider, e.g. "tailored_resume"
    system: string;
    user: string;
    schema: z.ZodType<T>;      // converted with z.toJSONSchema; the response is parsed with it
    timeoutMs: number;
  }): Promise<AiResult<T>>;
}
```

`getAiClient()` in `lib/ai/index.ts` returns the adapter chosen by `AI_PROVIDER`:

| `AI_PROVIDER` | Adapter | Notes |
|---------------|---------|-------|
| `groq` | `openai-compatible.ts`, base URL `https://api.groq.com/openai/v1` | `AI_MODEL`, `AI_API_KEY` required |
| `fake` | `fake.ts` | Returns the scripted answer named by a `FAKE_SCENARIO: <name>` line in the job description, from `tests/fixtures/tailoring/answers/<name>.json` (default `clean`). Works in the production build that Playwright runs, so it is selected only by `AI_PROVIDER=fake`, and refuses to load when `VERCEL_ENV=production` |

**Error mapping** (`openai-compatible.ts`): HTTP `429` → `QUOTA`; `5xx`, network errors → `UNAVAILABLE`; abort after `timeoutMs` → `TIMEOUT`; non-JSON body, refusal, or Zod failure → `INVALID_OUTPUT`. Requests use `temperature: 0.2` and `response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }`. Logs hold the code and HTTP status only, never the request or response body.

## Input (user message)

Built by `lib/resume/ai-input.ts`. Contains no name, contact email, phone, links, user ID or UUIDs (research §R3).

```text
<profile>
{"experience":[{"ref":"x1","title":"…","organization":"…","roleType":"Internship","start":"2025-06","end":"2025-08","current":false,
   "accomplishments":[{"ref":"a1","text":"…"},{"ref":"a2","text":"…"}]}],
 "projects":[{"ref":"p1","name":"…","role":"…","start":"2025-01","end":null,"accomplishments":[{"ref":"a3","text":"…"}],"skills":["s2"]}],
 "education":[{"ref":"d1","school":"…","credential":"…","field":"…","start":"2023-08","end":"2027-05","gpa":3.6,"gpaScale":4.0,"honors":"…",
   "courses":[{"ref":"c1","title":"…","term":"Fall 2024"}]}],
 "skills":[{"ref":"s1","name":"…","category":"Languages"}],
 "today":"2026-11"}
</profile>
<job_description>
…pasted text, unchanged…
</job_description>
```

## Output (`lib/resume/output-schema.ts`)

```ts
const outputSchema = z.object({
  analysis: z.object({
    company: z.string().max(200).nullable(),
    jobTitle: z.string().max(200).nullable(),
    asksForGpa: z.boolean(),
    requirements: z.array(z.object({
      text: z.string().max(300),
      kind: z.enum(["hard", "required", "preferred"]),
      category: z.enum(["skill", "experience", "education", "certification", "license",
                        "work_authorization", "clearance", "location", "other"]),
      evidence: z.enum(["strong", "partial", "none"]),
      refs: z.array(z.string()).max(20),        // short refs supporting it
    })).max(40),
  }),
  summary: z.array(z.object({ text: z.string().max(300), sources: z.array(z.string()).max(6) })).max(3),
  entries: z.array(z.object({
    ref: z.string(),                            // x… or p…
    rank: z.number().int().min(1),              // 1 = most relevant
    bullets: z.array(z.object({ text: z.string().max(400), sources: z.array(z.string()).min(0).max(6) })).max(6),
  })).max(30),
  skills: z.array(z.string()).max(40),          // s… refs, most relevant first
  courses: z.array(z.string()).max(8),          // c… refs, most relevant first
  suggestions: z.array(z.string().max(300)).max(6),
});
```

What the code does with it: references not in the request map are rejected (`UNKNOWN_SOURCE`) or ignored for skills and courses; requirements whose `category` is certification, license, work_authorization, clearance or location go to `notChecked` whatever their `evidence` (FR-026); the rest with `evidence: "none"` go to `unmet`; `asksForGpa` feeds the GPA rule (FR-013).

## Retry request

A second `generateJson` call with the same system prompt and input, plus:

```text
<rejected>
[{"entry":"x1","text":"…","sources":["a1"],"reasons":["NUMBER_NOT_IN_SOURCE"]}]
</rejected>
Rewrite only these bullets so they pass. Return {"replacements":[{"entry":"x1","text":"…","sources":["a1"]}]}.
```

Its schema is `{ replacements: [{ entry, text, sources }] }` (max 30). Replacements go through `verify` again; failures are dropped (FR-009).
