import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { discardedJobs, foundJobs, jobPostings, jobPreferences, jobSearches, jobSourceState, tailoredResumes } from "@/db/schema";
import { anonClient, createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-022, SC-008, data-model.md: users read only their own preferences,
// searches and found jobs; they write only their own preferences; searches,
// found jobs and the shared posting cache are written by the server only, so
// the daily limit and the AI review can't be bypassed through Supabase's REST API.

const password = "jobs-rls-password-1";

function searchRow(userId: string) {
  return { userId, status: "success", countsTowardLimit: true, preferences: {}, terms: [], sourceStatus: {}, aiReview: "complete" } as const;
}

function foundRow(userId: string, searchId: string, n: number) {
  return {
    userId,
    searchId,
    rank: n,
    source: "remoteok",
    externalId: `rls-${n}`,
    title: "Example Role",
    company: "Example Co",
    location: null,
    remote: true,
    roleKind: null,
    postedAt: new Date(),
    url: `https://remoteok.com/remote-jobs/rls-${n}`,
    description: "A fake description.",
    codeScore: 50,
    fit: 6,
    matchLevel: 67,
    matches: [],
    gaps: [],
    reason: null,
    reviewed: true,
  };
}

let userA: string;
let userB: string;
let tokenA: string;
let searchA: string;
let searchB: string;
let jobB: string;

beforeAll(async () => {
  const emailA = uniqueEmail("jrls-a");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(uniqueEmail("jrls-b"), password);
  tokenA = (await signedInClient(emailA, password)).session.access_token;
  await adminDb.insert(jobPreferences).values([{ userId: userA }, { userId: userB, location: "Example City" }]);
  [{ id: searchA }] = await adminDb.insert(jobSearches).values(searchRow(userA)).returning({ id: jobSearches.id });
  [{ id: searchB }] = await adminDb.insert(jobSearches).values(searchRow(userB)).returning({ id: jobSearches.id });
  await adminDb.insert(foundJobs).values(foundRow(userA, searchA, 1));
  [{ id: jobB }] = await adminDb.insert(foundJobs).values(foundRow(userB, searchB, 2)).returning({ id: foundJobs.id });
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
  await adminDb.execute(sql`delete from job_postings where external_id like 'rls-%'`);
  await adminDb.execute(sql`delete from job_source_state where board = 'rls-board'`);
});

const owned = [
  { name: "job_preferences", table: jobPreferences },
  { name: "job_searches", table: jobSearches },
  { name: "found_jobs", table: foundJobs },
];

describe("row level security on the job tables", () => {
  it("is enabled on all five tables", async () => {
    const rows = await adminDb.execute<{ rowsecurity: boolean }>(
      sql`select rowsecurity from pg_tables where schemaname = 'public' and tablename in ('job_preferences', 'job_searches', 'found_jobs', 'job_postings', 'job_source_state')`,
    );
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
  });

  describe.each(owned)("$name", ({ name, table }) => {
    it("lets a user read only their own rows", async () => {
      const rows = await withRls(tokenA, (tx) =>
        tx.execute<{ user_id: string }>(sql`select user_id from ${table} where user_id in (${userA}, ${userB})`),
      );
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.user_id === userA)).toBe(true);
    });

    it("is invisible to signed-out visitors", async () => {
      const { data } = await anonClient().from(name).select("*");
      expect(data ?? []).toHaveLength(0);
    });
  });
});

describe("preferences", () => {
  it("lets a user update and delete their own preferences, but not another user's", async () => {
    const own = await withRls(tokenA, (tx) => tx.execute(sql`update job_preferences set location = 'Example Town' where user_id = ${userA} returning 1`));
    expect(own).toHaveLength(1);
    const foreign = await withRls(tokenA, (tx) => tx.execute(sql`update job_preferences set location = 'Hacked' where user_id = ${userB} returning 1`));
    expect(foreign).toHaveLength(0);
    const foreignDelete = await withRls(tokenA, (tx) => tx.execute(sql`delete from job_preferences where user_id = ${userB} returning 1`));
    expect(foreignDelete).toHaveLength(0);
    const ownDelete = await withRls(tokenA, (tx) => tx.execute(sql`delete from job_preferences where user_id = ${userA} returning 1`));
    expect(ownDelete).toHaveLength(1);
  });

  it("lets a user insert their own preferences but not another user's", async () => {
    await withRls(tokenA, (tx) => tx.insert(jobPreferences).values({ userId: userA, remoteOnly: true }));
    await expect(withRls(tokenA, (tx) => tx.insert(jobPreferences).values({ userId: userB }))).rejects.toThrow();
  });

  it("refuses an unknown role kind and a one-character location", async () => {
    await expect(adminDb.update(jobPreferences).set({ roleKinds: ["volunteer"] }).where(sql`user_id = ${userB}`)).rejects.toThrow();
    await expect(adminDb.update(jobPreferences).set({ location: "X" }).where(sql`user_id = ${userB}`)).rejects.toThrow();
  });
});

describe("only the server writes searches and found jobs", () => {
  it("refuses a user inserting a search, even as themselves", async () => {
    await expect(withRls(tokenA, (tx) => tx.insert(jobSearches).values(searchRow(userA)))).rejects.toThrow();
  });

  it("refuses a user inserting a found job, even into their own search", async () => {
    await expect(withRls(tokenA, (tx) => tx.insert(foundJobs).values(foundRow(userA, searchA, 9)))).rejects.toThrow();
  });

  it.each(["job_searches", "found_jobs"])("does not let a user update or delete %s, even their own", async (name) => {
    const table = sql.identifier(name);
    const updated = await withRls(tokenA, (tx) => tx.execute(sql`update ${table} set user_id = user_id where user_id = ${userA} returning 1`));
    expect(updated).toHaveLength(0);
    const deleted = await withRls(tokenA, (tx) => tx.execute(sql`delete from ${table} where user_id = ${userA} returning 1`));
    expect(deleted).toHaveLength(0);
  });

  it("refuses a found job pointing at another user's search", async () => {
    await expect(adminDb.insert(foundJobs).values(foundRow(userA, searchB, 10))).rejects.toThrow();
  });

  it("refuses a found job with a non-https link", async () => {
    await expect(adminDb.insert(foundJobs).values({ ...foundRow(userB, searchB, 11), url: "http://example.test/x" })).rejects.toThrow();
  });

  it("can't read another user's found job by id", async () => {
    const rows = await withRls(tokenA, (tx) => tx.execute(sql`select id from found_jobs where id = ${jobB}`));
    expect(rows).toHaveLength(0);
  });
});

describe("the shared cache is server only", () => {
  beforeAll(async () => {
    await adminDb.insert(jobPostings).values({
      source: "remoteok",
      board: null,
      externalId: "rls-cache-1",
      dedupeKey: "example co|example role|",
      title: "Example Role",
      company: "Example Co",
      location: null,
      remote: true,
      roleKind: null,
      postedAt: new Date(),
      url: "https://remoteok.com/remote-jobs/rls-cache-1",
      description: "A fake description.",
    });
    await adminDb.insert(jobSourceState).values({ source: "remoteok", board: "rls-board", robotsHost: "remoteok.com" });
  });

  it.each(["job_postings", "job_source_state"])("%s can't be read, changed or deleted by a user", async (name) => {
    const table = sql.identifier(name);
    expect(await withRls(tokenA, (tx) => tx.execute(sql`select 1 from ${table}`))).toHaveLength(0);
    expect(await withRls(tokenA, (tx) => tx.execute(sql`update ${table} set source = source returning 1`))).toHaveLength(0);
    expect(await withRls(tokenA, (tx) => tx.execute(sql`delete from ${table} returning 1`))).toHaveLength(0);
    const { data } = await anonClient().from(name).select("*");
    expect(data ?? []).toHaveLength(0);
  });

  it("refuses a user inserting into the cache", async () => {
    await expect(
      withRls(tokenA, (tx) => tx.execute(sql`insert into job_source_state (source, board, robots_host) values ('lever', 'x', 'api.lever.co')`)),
    ).rejects.toThrow();
  });
});

describe("tailored_resumes source job (003 table)", () => {
  it("still has no update policy, so a user can't set source_job_url", async () => {
    const updated = await withRls(tokenA, (tx) =>
      tx.execute(sql`update tailored_resumes set source_job_url = 'https://evil.example.test' where user_id = ${userA} returning 1`),
    );
    expect(updated).toHaveLength(0);
  });

  it("requires the four source columns to be all set or all null", async () => {
    const base = {
      userId: userB,
      status: "unsaved",
      jobDescription: "A fake job description. ".repeat(10),
      content: {},
      report: {},
      fingerprints: {},
      promptVersion: "test",
      model: "fake-model",
    };
    await expect(adminDb.insert(tailoredResumes).values({ ...base, sourceJobTitle: "Example Role" })).rejects.toThrow();
    await expect(
      adminDb.insert(tailoredResumes).values({
        ...base,
        sourceJobTitle: "Example Role",
        sourceJobCompany: "Example Co",
        sourceJobUrl: "http://example.test/x",
        sourceName: "remoteok",
      }),
    ).rejects.toThrow();
    await adminDb.insert(tailoredResumes).values({
      ...base,
      sourceJobTitle: "Example Role",
      sourceJobCompany: "Example Co",
      sourceJobUrl: "https://remoteok.com/remote-jobs/x",
      sourceName: "remoteok",
    });
  });
});

describe("discarded jobs (FR-030)", () => {
  const discarded = (userId: string, n: number) => ({
    userId,
    source: "remoteok",
    externalId: `rls-d-${n}`,
    dedupeKey: `example co|example role ${n}|`,
    title: `Example Role ${n}`,
    company: "Example Co",
    location: null,
    remote: true,
    postedAt: new Date(),
    url: `https://remoteok.com/remote-jobs/rls-d-${n}`,
  });

  it("has row level security on", async () => {
    const [row] = await adminDb.execute<{ rowsecurity: boolean }>(sql`select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'discarded_jobs'`);
    expect(row.rowsecurity).toBe(true);
  });

  it("lets a user add, read and remove only their own", async () => {
    await withRls(tokenA, (tx) => tx.insert(discardedJobs).values(discarded(userA, 1)));
    await expect(withRls(tokenA, (tx) => tx.insert(discardedJobs).values(discarded(userB, 2)))).rejects.toThrow();
    await adminDb.insert(discardedJobs).values(discarded(userB, 3));

    const seen = await withRls(tokenA, (tx) => tx.execute<{ user_id: string }>(sql`select user_id from discarded_jobs where user_id in (${userA}, ${userB})`));
    expect(seen.map((r) => r.user_id)).toEqual([userA]);
    const foreignDelete = await withRls(tokenA, (tx) => tx.execute(sql`delete from discarded_jobs where user_id = ${userB} returning 1`));
    expect(foreignDelete).toHaveLength(0);
    const foreignUpdate = await withRls(tokenA, (tx) => tx.execute(sql`update discarded_jobs set title = 'x' where user_id = ${userA} returning 1`));
    expect(foreignUpdate).toHaveLength(0);
    const { data } = await anonClient().from("discarded_jobs").select("*");
    expect(data ?? []).toHaveLength(0);
  });

  it("refuses a non-https link and an unknown source", async () => {
    await expect(adminDb.insert(discardedJobs).values({ ...discarded(userA, 4), url: "http://example.test/x" })).rejects.toThrow();
    await expect(adminDb.insert(discardedJobs).values({ ...discarded(userA, 5), source: "indeed" })).rejects.toThrow();
  });
});
