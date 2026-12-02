import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { searchesLeftToday, startSearch } from "@/db/queries/jobs";
import { withRls } from "@/db/client";
import { jobSearches } from "@/db/schema";
import { DEFAULT_PREFERENCES } from "@/lib/jobs/schemas";
import { runSearch } from "@/lib/jobs/search.server";
import { clearJobCache, fakePosting, markSourcesFresh, seedPostings } from "../helpers/job-cache";
import { seedProfile } from "../helpers/seed-profile";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-011, FR-012, research.md §R7: one search at a time per user, and 5
// counted searches per UTC day. A search where every source failed doesn't count.

const password = "job-limit-password-1";
let userId: string;
let token: string;

beforeAll(async () => {
  const email = uniqueEmail("jlimit");
  userId = await createPasswordUser(email, password);
  await seedProfile(userId, "student");
  token = (await signedInClient(email, password)).session.access_token;
});

afterAll(async () => {
  await deleteUser(userId);
  await clearJobCache();
});

beforeEach(async () => {
  await adminDb.delete(jobSearches).where(eq(jobSearches.userId, userId));
});

async function addSearches(n: number, status: "success" | "failed" | "daily_limit" | "running", startedAt = new Date()) {
  await adminDb.insert(jobSearches).values(
    Array.from({ length: n }, () => ({ userId, status, countsTowardLimit: status === "success" || status === "running", startedAt })),
  );
}

describe("one search at a time", () => {
  it("refuses a second search while one has been running for under 2 minutes", async () => {
    await addSearches(1, "running", new Date(Date.now() - 60_000));
    expect(await startSearch(userId, DEFAULT_PREFERENCES)).toEqual({ ok: false, code: "SEARCH_RUNNING" });
  });

  it("doesn't let a search running for over 2 minutes block a new one", async () => {
    await addSearches(1, "running", new Date(Date.now() - 3 * 60_000));
    expect((await startSearch(userId, DEFAULT_PREFERENCES)).ok).toBe(true);
  });

  it("lets only one of two simultaneous searches start", async () => {
    const results = await Promise.all([startSearch(userId, DEFAULT_PREFERENCES), startSearch(userId, DEFAULT_PREFERENCES)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
});

describe("daily limit", () => {
  it("refuses the 6th counted search of the day, says when it resets, and records a refusal that doesn't count", async () => {
    await addSearches(5, "success");
    const result = await startSearch(userId, DEFAULT_PREFERENCES);
    const tomorrow = new Date();
    tomorrow.setUTCHours(24, 0, 0, 0);
    expect(result).toEqual({ ok: false, code: "DAILY_LIMIT", resetsAt: tomorrow.toISOString() });
    const [refusal] = await adminDb.select().from(jobSearches).where(eq(jobSearches.status, "daily_limit"));
    expect(refusal).toMatchObject({ userId, countsTowardLimit: false });
    expect(await withRls(token, (tx) => searchesLeftToday(tx))).toBe(0);
  });

  it("doesn't count yesterday's searches, failed searches or refusals", async () => {
    await addSearches(5, "success", new Date(Date.now() - 26 * 3600_000));
    await addSearches(3, "failed");
    await addSearches(3, "daily_limit");
    await addSearches(4, "success");
    expect(await withRls(token, (tx) => searchesLeftToday(tx))).toBe(1);
    expect((await startSearch(userId, DEFAULT_PREFERENCES)).ok).toBe(true);
  });

  it("doesn't count a search where every source failed", async () => {
    await clearJobCache();
    // Every board stale and no cached postings: the fake robots files are swapped for failures.
    const failing = { get: async () => ({ ok: false as const, code: "UNREACHABLE" as const }) };
    const result = await runSearch({ id: userId }, token, { http: failing });
    expect(result).toEqual({ ok: false, code: "ALL_SOURCES_FAILED" });
    const [row] = await adminDb.select().from(jobSearches).where(eq(jobSearches.userId, userId));
    expect(row).toMatchObject({ status: "failed", countsTowardLimit: false });
    expect(row.sourceStatus).toEqual({ greenhouse: "UNREACHABLE", lever: "UNREACHABLE", remoteok: "UNREACHABLE", arbeitnow: "UNREACHABLE" });
  });

  it("counts a successful search", async () => {
    await clearJobCache();
    await markSourcesFresh();
    await seedPostings([fakePosting()]);
    const before = await withRls(token, (tx) => searchesLeftToday(tx));
    await runSearch({ id: userId }, token);
    expect(await withRls(token, (tx) => searchesLeftToday(tx))).toBe(before - 1);
  });
});
