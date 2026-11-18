import { describe, expect, it } from "vitest";
import { getAiClient } from "@/lib/ai";
import { findCandidates } from "@/lib/jobs/candidates";
import { dedupeKey } from "@/lib/jobs/dedupe";
import { jobsEnv } from "@/lib/env.server";
import { reviewCandidates } from "@/lib/jobs/review";
import { REVIEW_PROMPT_VERSION } from "@/lib/jobs/review-prompt";
import { arbeitnow } from "@/lib/jobs/sources/arbeitnow";
import { greenhouse } from "@/lib/jobs/sources/greenhouse";
import { lever } from "@/lib/jobs/sources/lever";
import { remoteok } from "@/lib/jobs/sources/remoteok";
import type { CachedPosting, JobSource, NormalizedPosting } from "@/lib/jobs/types";
import { fixture, stubFetch } from "../tests/helpers/jobs";
import { profileFromFixture } from "../tests/helpers/resume-profile";

// Review prompt evaluation against the real provider (contracts/job-review.md,
// task T048). Run by hand with `npm run eval:jobs` when the prompt changes;
// never in CI. Fake profiles against the saved e2e postings (with the fake-AI
// markers removed); prints counts and timings only, never text.

const PROFILES = ["student", "experienced", "full"] as const;
/** Postings no profile here should be kept for: unrelated fields or senior asks. */
const SHOULD_REJECT = ["Registered Nurse", "Long Haul Truck Driver", "Pflegefachkraft (Nurse)", "Junior Full Stack Developer"];

async function e2ePostings(now: Date): Promise<CachedPosting[]> {
  const sets: [JobSource, string, { token: string; company: string | null }][] = [
    [greenhouse, "greenhouse.json", { token: "examplerobotics", company: "Example Robotics" }],
    [lever, "lever-quota.json", { token: "examplehealth", company: "Example Health Labs" }],
    [remoteok, "remoteok.json", { token: "", company: null }],
    [arbeitnow, "arbeitnow.json", { token: "", company: null }],
  ];
  const all: NormalizedPosting[] = [];
  for (const [source, file, board] of sets) {
    const result = await source.fetchBoard(board, stubFetch(fixture("e2e", file, now)).http, now);
    if (result.ok) all.push(...result.postings);
  }
  return all
    .filter((posting) => !posting.description.includes("FAKE_SCENARIO"))
    .map((posting, i) => ({
      ...posting,
      id: `eval-${i}`,
      dedupeKey: dedupeKey(posting),
      description: posting.description.replace(/FAKE_(FIT|REVIEW):[^\n]*\n?/g, ""),
    }));
}

describe("job review prompt evaluation", () => {
  it(
    "reviews each profile's candidates",
    async () => {
      expect(process.env.AI_PROVIDER, "Set AI_PROVIDER=groq (and AI_API_KEY) in .env.local").toBe("groq");
      const model = jobsEnv().JOBS_AI_MODEL;
      const { client } = await getAiClient({ model });
      const now = new Date();
      const postings = await e2ePostings(now);
      const prefs = { location: null, includeRemote: true, remoteOnly: false, roleKinds: [] };
      const rows = [];

      for (const name of PROFILES) {
        const profile = profileFromFixture(name);
        const candidates = findCandidates(postings, profile, prefs, now);
        const started = performance.now();
        const outcome = await reviewCandidates({ profile, preferences: prefs, candidates, client, model, now, timeLeft: () => 60_000 });
        const keptTitles = new Set(outcome.jobs.filter((job) => job.reviewed).map((job) => job.title));
        rows.push({
          profile: name,
          candidates: candidates.length,
          reviewed: outcome.reviewed,
          kept: outcome.jobs.filter((job) => job.reviewed).length,
          rejected: outcome.rejected,
          keptShouldReject: SHOULD_REJECT.filter((title) => keptTitles.has(title)).length,
          rounds: outcome.rounds,
          aiReview: outcome.aiReview,
          seconds: Math.round((performance.now() - started) / 100) / 10,
        });
      }
      console.log(`review prompt ${REVIEW_PROMPT_VERSION}, model ${model}`);
      console.table(rows);
      for (const row of rows) expect(row.aiReview, `${row.profile}: the review didn't complete`).toBe("complete");
    },
  );
});
