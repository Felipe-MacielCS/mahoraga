import { sql } from "drizzle-orm";
import { adminDb } from "@/db/client";
import { jobPostings, jobSourceState } from "@/db/schema";
import { dedupeKey } from "@/lib/jobs/dedupe";
import type { NormalizedPosting } from "@/lib/jobs/types";

// Integration helpers for feature 004: put fake postings straight into the
// shared cache and mark every fake board fresh, so a search reads exactly
// these postings without fetching. All content is invented (Constitution V).

export async function clearJobCache(): Promise<void> {
  await adminDb.execute(sql`delete from job_postings`);
  await adminDb.execute(sql`delete from job_source_state`);
}

/** Marks the fake boards (tests/fixtures/jobs/fake-sources.json) as fetched just now. */
export async function markSourcesFresh(): Promise<void> {
  const now = new Date();
  await adminDb
    .insert(jobSourceState)
    .values([
      { source: "greenhouse", board: "examplerobotics", robotsHost: "boards-api.greenhouse.io", lastSuccessAt: now, lastStatus: "ok" },
      { source: "lever", board: "examplehealth", robotsHost: "api.lever.co", lastSuccessAt: now, lastStatus: "ok" },
      { source: "remoteok", board: "", robotsHost: "remoteok.com", lastSuccessAt: now, lastStatus: "ok" },
      { source: "arbeitnow", board: "", robotsHost: "www.arbeitnow.com", lastSuccessAt: now, lastStatus: "ok" },
    ])
    .onConflictDoUpdate({ target: [jobSourceState.source, jobSourceState.board], set: { lastSuccessAt: now, lastStatus: "ok" } });
}

let counter = 0;

export function fakePosting(overrides: Partial<NormalizedPosting> = {}): NormalizedPosting {
  counter += 1;
  return {
    source: "remoteok",
    board: null,
    externalId: `seed-${Date.now()}-${counter}`,
    title: `Software Engineer ${counter}`,
    company: `Example Company ${counter}`,
    location: "Worldwide",
    remote: true,
    roleKind: null,
    postedAt: new Date(Date.now() - 86_400_000),
    url: `https://remoteok.com/remote-jobs/seed-${counter}`,
    description: "Build web apps with TypeScript, React and SQL. ".repeat(6),
    ...overrides,
  };
}

export async function seedPostings(postings: NormalizedPosting[]): Promise<void> {
  if (postings.length === 0) return;
  await adminDb.insert(jobPostings).values(postings.map((posting) => ({ ...posting, dedupeKey: dedupeKey(posting) })));
}
