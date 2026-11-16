import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { latestSearch } from "@/db/queries/jobs";
import { discardedJobs, foundJobs, generationEvents, jobPreferences, jobSearches } from "@/db/schema";
import { dedupeKey } from "@/lib/jobs/dedupe";
import { runSearch } from "@/lib/jobs/search.server";
import { clearJobCache, fakePosting, markSourcesFresh, seedPostings } from "../helpers/job-cache";
import { seedProfile } from "../helpers/seed-profile";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-014 to FR-014d, FR-018, SC-003a, research.md §R6–R7: the whole search
// with fake sources and the fake AI: only kept jobs are stored, ranked;
// rejections bring more candidates in rounds; an unavailable AI falls back
// to code-ranked jobs; a new search replaces the last one.

const password = "job-search-password-1";
let userId: string;
let token: string;

beforeAll(async () => {
  const email = uniqueEmail("jsearch");
  userId = await createPasswordUser(email, password);
  await seedProfile(userId, "student");
  token = (await signedInClient(email, password)).session.access_token;
});

afterAll(async () => {
  await deleteUser(userId);
  await clearJobCache();
});

beforeEach(async () => {
  await clearJobCache();
  await markSourcesFresh();
  await adminDb.delete(jobSearches).where(eq(jobSearches.userId, userId));
  await adminDb.delete(jobPreferences).where(eq(jobPreferences.userId, userId));
});

const user = () => ({ id: userId });
const stored = () => adminDb.select().from(foundJobs).where(eq(foundJobs.userId, userId)).orderBy(foundJobs.rank);
const listedAsDiscarded = (job: typeof foundJobs.$inferSelect) => ({
  source: job.source,
  externalId: job.externalId,
  dedupeKey: dedupeKey(job),
  title: job.title,
  company: job.company,
  location: job.location,
  remote: job.remote,
  postedAt: job.postedAt,
  url: job.url,
});
const searchRow = async (id: string) => (await adminDb.select().from(jobSearches).where(eq(jobSearches.id, id)))[0];

describe("runSearch", () => {
  it("leaves out a discarded job, and its copy from another source, before the AI review (FR-030)", async () => {
    const kept = fakePosting({ title: "Software Engineering Intern", description: "FAKE_FIT: 8\nTypeScript, React, SQL and Node.js." });
    const gone = fakePosting({ title: "Data Analyst Intern", company: "Example Data", description: "FAKE_FIT: 7\nSQL and TypeScript dashboards." });
    const copy = { ...gone, source: "arbeitnow" as const, externalId: `${gone.externalId}-copy`, url: `https://www.arbeitnow.com/jobs/${gone.externalId}` };
    await seedPostings([kept, gone, copy]);
    await adminDb.insert(discardedJobs).values({
      userId,
      source: gone.source,
      externalId: gone.externalId,
      dedupeKey: dedupeKey(gone),
      title: gone.title,
      company: gone.company,
      location: gone.location,
      remote: gone.remote,
      postedAt: gone.postedAt,
      url: gone.url,
    });
    try {
      const result = await runSearch(user(), token);
      if (!result.ok) throw new Error(result.code);
      expect((await stored()).map((job) => job.title)).toEqual(["Software Engineering Intern"]);
      expect(await searchRow(result.data.searchId)).toMatchObject({ candidatesFound: 1, reviewed: 1 });

      // Discarding the listed job takes it out of the list at once.
      const [listed] = await stored();
      expect((await withRls(token, (tx) => latestSearch(tx))).jobs).toHaveLength(1);
      await adminDb.insert(discardedJobs).values({ ...listedAsDiscarded(listed), userId });
      expect((await withRls(token, (tx) => latestSearch(tx))).jobs).toHaveLength(0);
    } finally {
      await adminDb.delete(discardedJobs).where(eq(discardedJobs.userId, userId));
    }
  });

  it("stores only kept jobs, ranked by match level, and drops unrelated postings", async () => {
    await seedPostings([
      fakePosting({ title: "Software Engineering Intern", description: "FAKE_FIT: 8\nTypeScript, React, SQL and Node.js." }),
      fakePosting({ title: "Web Developer", description: "FAKE_FIT: 3\nSome JavaScript." }),
      fakePosting({ title: "Backend Developer", description: "FAKE_REVIEW: reject\nPython and SQL." }),
      fakePosting({ title: "Registered Nurse", description: "Patient care on night shifts." }),
    ]);
    const result = await runSearch(user(), token);
    expect(result).toMatchObject({ ok: true, data: { kept: 2, status: "success" } });
    const jobs = await stored();
    expect(jobs.map((job) => job.title)).toEqual(["Software Engineering Intern", "Web Developer"]);
    expect(jobs.map((job) => job.rank)).toEqual([1, 2]);
    expect(jobs[0].matchLevel).toBeGreaterThan(jobs[1].matchLevel);
    expect(jobs.every((job) => job.reviewed && job.fit !== null)).toBe(true);
    expect(jobs[0].matches).toEqual([{ kind: "skill", id: expect.any(String), label: "TypeScript" }]);
    const row = await searchRow(result.ok ? result.data.searchId : "");
    expect(row).toMatchObject({ status: "success", kept: 2, rejected: 1, reviewed: 3, candidatesFound: 3, rounds: 1, aiReview: "complete", countsTowardLimit: true });
  });

  it("reviews a second round when the first keeps fewer than 20", async () => {
    // 30 candidates, all kept: round 1 keeps 10 (< 20), so round 2 runs and reaches 20.
    await seedPostings(Array.from({ length: 30 }, () => fakePosting({ description: "TypeScript and SQL work." })));
    const result = await runSearch(user(), token);
    if (!result.ok) throw new Error(result.code);
    const row = await searchRow(result.data.searchId);
    expect(row).toMatchObject({ rounds: 2, reviewed: 20, kept: 20, rejected: 0, candidatesFound: 30 });
    expect(await stored()).toHaveLength(20);
  });

  it("stops after 3 rounds", async () => {
    await seedPostings(Array.from({ length: 45 }, () => fakePosting({ description: "FAKE_REVIEW: reject\nTypeScript and SQL work." })));
    const result = await runSearch(user(), token);
    if (!result.ok) throw new Error(result.code);
    const row = await searchRow(result.data.searchId);
    expect(row).toMatchObject({ rounds: 3, reviewed: 30, kept: 0, status: "no_results" });
  });

  it("falls back to unreviewed jobs when the AI quota runs out mid-search (FR-014d)", async () => {
    const strong = "TypeScript React SQL Node.js PostgreSQL Python Git JavaScript";
    await seedPostings([
      ...Array.from({ length: 10 }, (_, i) => fakePosting({ title: `Software Developer ${i}`, description: `${strong}. FAKE_FIT: 7` })),
      fakePosting({ title: "Analyst", description: "FAKE_SCENARIO: quota\nSome SQL." }),
      fakePosting({ title: "Data Clerk", description: "Some SQL." }),
    ]);
    const result = await runSearch(user(), token);
    if (!result.ok) throw new Error(result.code);
    const jobs = await stored();
    expect(jobs.filter((job) => job.reviewed)).toHaveLength(10);
    expect(jobs.filter((job) => !job.reviewed).map((job) => job.title).sort()).toEqual(["Analyst", "Data Clerk"]);
    expect(jobs.filter((job) => !job.reviewed).every((job) => job.fit === null)).toBe(true);
    expect(await searchRow(result.data.searchId)).toMatchObject({ status: "partial", aiReview: "partial" });
  });

  it("marks the review unavailable when the first round fails", async () => {
    await seedPostings([fakePosting({ description: "FAKE_SCENARIO: quota\nTypeScript." }), fakePosting()]);
    const result = await runSearch(user(), token);
    if (!result.ok) throw new Error(result.code);
    const jobs = await stored();
    expect(jobs).toHaveLength(2);
    expect(jobs.every((job) => !job.reviewed)).toBe(true);
    expect(await searchRow(result.data.searchId)).toMatchObject({ status: "partial", aiReview: "unavailable", reviewed: 0 });
  });

  it("replaces the previous search's jobs", async () => {
    await seedPostings([fakePosting({ title: "First Software Role" })]);
    await runSearch(user(), token);
    await clearJobCache();
    await markSourcesFresh();
    await seedPostings([fakePosting({ title: "Second Software Role" })]);
    await runSearch(user(), token);
    expect((await stored()).map((job) => job.title)).toEqual(["Second Software Role"]);
  });

  it("applies the saved preferences and stores their snapshot", async () => {
    await adminDb.insert(jobPreferences).values({ userId, remoteOnly: true });
    await seedPostings([fakePosting({ title: "On-site Software Role", remote: false, location: "Example City" }), fakePosting({ title: "Remote Software Role" })]);
    const result = await runSearch(user(), token);
    if (!result.ok) throw new Error(result.code);
    expect((await stored()).map((job) => job.title)).toEqual(["Remote Software Role"]);
    expect((await searchRow(result.data.searchId)).preferences).toMatchObject({ remoteOnly: true });
  });

  it("stores counts, terms and source status but no profile or posting text", async () => {
    await seedPostings([fakePosting({ title: "Software Role", description: "UNIQUE-POSTING-TEXT TypeScript" })]);
    const result = await runSearch(user(), token);
    if (!result.ok) throw new Error(result.code);
    const row = await searchRow(result.data.searchId);
    const json = JSON.stringify(row);
    expect(row.sourceStatus).toEqual({ greenhouse: "ok", lever: "ok", remoteok: "ok", arbeitnow: "ok" });
    expect(row.terms).toContain("typescript");
    expect(json).not.toContain("UNIQUE-POSTING-TEXT");
    expect(json).not.toContain("Jordan");
    expect(json).not.toContain("example.test");
  });

  it("creates no generation events: a search alone never generates a resume", async () => {
    await seedPostings([fakePosting()]);
    await runSearch(user(), token);
    expect(await adminDb.select().from(generationEvents).where(eq(generationEvents.userId, userId))).toHaveLength(0);
  });

  it("refuses a profile without skills, experience or projects", async () => {
    const email = uniqueEmail("jsearch-empty");
    const emptyId = await createPasswordUser(email, password);
    try {
      const emptyToken = (await signedInClient(email, password)).session.access_token;
      expect(await runSearch({ id: emptyId }, emptyToken)).toEqual({ ok: false, code: "PROFILE_INCOMPLETE" });
    } finally {
      await deleteUser(emptyId);
    }
  });
});
