import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { dropNulls } from "./strict-schema";
import type { AiClient, AiRequest, AiResult } from "./types";

// Scripted answers for tests (contracts/ai-interface.md). A line
// `FAKE_SCENARIO: <name>` in the job description picks
// tests/fixtures/tailoring/answers/<name>.json (default `clean`); a retry
// request (it contains <rejected>) gets retry-<name>.json, or no
// replacements. It runs in the production build Playwright uses, so it is
// chosen only by AI_PROVIDER=fake and never on a Vercel production deployment.
//
// Feature 004: `job_review` requests are answered without fixtures
// (contracts/job-review.md §Fake adapter): every candidate is kept with `fit`
// from a `FAKE_FIT: n` line in its description (default 6) and match `s1`,
// except candidates whose description contains `FAKE_REVIEW: reject`.

if (process.env.VERCEL_ENV === "production") {
  throw new Error("The fake AI adapter must not run in production. Set AI_PROVIDER=groq.");
}

const ANSWERS = path.join(process.cwd(), "tests", "fixtures", "tailoring", "answers");
const SCENARIO = /FAKE_SCENARIO:\s*([a-z0-9-]+)/;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readAnswer(name: string): Promise<unknown | null> {
  try {
    return JSON.parse(await readFile(path.join(ANSWERS, `${name}.json`), "utf8"));
  } catch {
    return null;
  }
}

type FakeCandidate = { ref?: unknown; description?: unknown };

function fakeReview<T>(request: AiRequest<T>, model: string): AiResult<T> {
  let candidates: FakeCandidate[] = [];
  try {
    const list = JSON.parse(request.user.split("<candidates>")[1]?.split("</candidates>")[0] ?? "[]");
    if (Array.isArray(list)) candidates = list;
  } catch {
    return { ok: false, code: "INVALID_OUTPUT" };
  }
  const reviews = candidates.map((candidate) => {
    const description = typeof candidate.description === "string" ? candidate.description : "";
    const fit = Number(/FAKE_FIT:\s*([1-8])/.exec(description)?.[1] ?? 6);
    const keep = !description.includes("FAKE_REVIEW: reject");
    return {
      ref: String(candidate.ref),
      keep,
      fit,
      matches: ["s1"],
      gaps: keep ? ["Experience with Kubernetes"] : [],
      reason: keep ? "The posting asks for skills listed in the profile." : "The posting asks for more experience than the profile shows.",
    };
  });
  const parsed = request.schema.safeParse({ reviews });
  return parsed.success ? { ok: true, data: parsed.data, model } : { ok: false, code: "INVALID_OUTPUT" };
}

export function createFakeClient(model: string): AiClient {
  return {
    async generateJson<T>(request: AiRequest<T>): Promise<AiResult<T>> {
      const scenario = SCENARIO.exec(request.user)?.[1] ?? "clean";
      const isRetry = request.user.includes("<rejected>");

      if (scenario === "timeout") {
        await sleep(2_000);
        return { ok: false, code: "TIMEOUT" };
      }
      if (scenario === "quota") return { ok: false, code: "QUOTA" };
      if (scenario === "unavailable") return { ok: false, code: "UNAVAILABLE" };
      if (scenario === "invalid-json") return { ok: false, code: "INVALID_OUTPUT" };
      // Gives a test time to leave the page while the generation runs.
      if (scenario === "slow") await sleep(3_000);
      if (request.name === "job_review") return fakeReview(request, model);

      const answerName = scenario === "slow" ? "clean" : scenario;
      const answer = isRetry ? ((await readAnswer(`retry-${answerName}`)) ?? { replacements: [] }) : await readAnswer(answerName);
      if (answer === null) return { ok: false, code: "INVALID_OUTPUT" };

      const parsed = request.schema.safeParse(answer);
      const data = parsed.success ? parsed : request.schema.safeParse(dropNulls(answer));
      return data.success ? { ok: true, data: data.data, model } : { ok: false, code: "INVALID_OUTPUT" };
    },
  };
}
