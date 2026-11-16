import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { databaseRobotsStore, freshPostings, replacePostings } from "@/db/queries/job-postings";
import { jobPostings, jobSourceState } from "@/db/schema";
import { createPoliteFetch } from "@/lib/jobs/fetch.server";
import { refreshSources } from "@/lib/jobs/refresh.server";
import type { NormalizedPosting, PoliteFetch } from "@/lib/jobs/types";

// research.md §R3: the shared cache. A board is fetched only when stale (12 h),
// a fetch replaces that board's postings, old postings go, a failure keeps the
// old ones, two refreshes at once fetch once, and robots.txt is reused for 24 h.

/** The real fake-mode PoliteFetch, counting what it is asked for. */
function countingFetch(inner: PoliteFetch = createPoliteFetch({ mode: "fake", robotsStore: databaseRobotsStore() })) {
  const urls: string[] = [];
  return {
    urls,
    http: {
      async get(url: string) {
        urls.push(url);
        return inner.get(url);
      },
    } satisfies PoliteFetch,
  };
}

const posting = (externalId: string, overrides: Partial<NormalizedPosting> = {}): NormalizedPosting => ({
  source: "remoteok",
  board: null,
  externalId,
  title: `Example Role ${externalId}`,
  company: "Example Co",
  location: null,
  remote: true,
  roleKind: null,
  postedAt: new Date(),
  url: `https://remoteok.com/remote-jobs/${externalId}`,
  description: "A fake description.",
  ...overrides,
});

beforeEach(async () => {
  await adminDb.execute(sql`delete from job_postings`);
  await adminDb.execute(sql`delete from job_source_state`);
});

describe("refreshSources", () => {
  it("fetches every stale board once and fills the cache", async () => {
    const net = countingFetch();
    const report = await refreshSources({ http: net.http, mode: "fake" });
    expect(report.status).toEqual({ greenhouse: "ok", lever: "ok", remoteok: "ok", arbeitnow: "ok" });
    expect(net.urls).toHaveLength(4);
    const cached = await freshPostings(new Date());
    expect(new Set(cached.map((p) => p.source))).toEqual(new Set(["greenhouse", "lever", "remoteok", "arbeitnow"]));
  });

  it("doesn't fetch a board refreshed in the last 12 hours", async () => {
    await refreshSources({ http: countingFetch().http, mode: "fake" });
    const again = countingFetch();
    await refreshSources({ http: again.http, mode: "fake" });
    expect(again.urls).toHaveLength(0);
  });

  it("fetches again once a board is over 12 hours old", async () => {
    await refreshSources({ http: countingFetch().http, mode: "fake" });
    await adminDb
      .update(jobSourceState)
      .set({ lastSuccessAt: new Date(Date.now() - 13 * 3600_000), lastAttemptAt: new Date(Date.now() - 13 * 3600_000) })
      .where(eq(jobSourceState.source, "remoteok"));
    const again = countingFetch();
    await refreshSources({ http: again.http, mode: "fake" });
    expect(again.urls).toEqual(["https://remoteok.com/api"]);
  });

  it("makes one fetch when two searches refresh at the same time", async () => {
    const net = countingFetch();
    await Promise.all([refreshSources({ http: net.http, mode: "fake" }), refreshSources({ http: net.http, mode: "fake" })]);
    expect(net.urls.filter((url) => url === "https://remoteok.com/api")).toHaveLength(1);
    expect(net.urls).toHaveLength(4);
  });

  it("keeps the old postings and records the code when a fetch fails", async () => {
    await refreshSources({ http: countingFetch().http, mode: "fake" });
    const before = (await freshPostings(new Date(), ["remoteok"])).length;
    await adminDb.update(jobSourceState).set({ lastSuccessAt: null, lastAttemptAt: null }).where(eq(jobSourceState.source, "remoteok"));
    const failing: PoliteFetch = { get: async () => ({ ok: false, code: "UNREACHABLE" }) };
    const report = await refreshSources({ http: failing, mode: "fake" });
    expect(report.status.remoteok).toBe("UNREACHABLE");
    expect((await freshPostings(new Date(), ["remoteok"])).length).toBe(before);
    const [state] = await adminDb.select().from(jobSourceState).where(sql`source = 'remoteok' and board = ''`);
    expect(state.lastStatus).toBe("UNREACHABLE");
  });

  it("stores robots.txt and reuses it for 24 hours", async () => {
    const store = databaseRobotsStore();
    const net = countingFetch(createPoliteFetch({ mode: "fake", robotsStore: store }));
    await refreshSources({ http: net.http, mode: "fake" });
    const saved = await store.load("remoteok.com");
    expect(saved).toMatchObject({ status: "ok" });
    expect(saved?.body).toContain("User-agent");
    expect(Date.now() - (saved?.fetchedAt.getTime() ?? 0)).toBeLessThan(60_000);
  });
});

describe("freshPostings with boards", () => {
  it("reads only the configured boards, so a leftover board's postings are never shown", async () => {
    await adminDb.insert(jobPostings).values([
      { ...posting("kept", { source: "lever", board: "configured" }), dedupeKey: "k1" },
      { ...posting("leftover", { source: "lever", board: "dropped" }), dedupeKey: "k2" },
      { ...posting("remote"), dedupeKey: "k3" },
    ]);
    const rows = await freshPostings(new Date(), undefined, [
      { source: "lever", board: "configured" },
      { source: "remoteok", board: "" },
    ]);
    expect(rows.map((r) => r.externalId).sort()).toEqual(["kept", "remote"]);
    expect(await freshPostings(new Date(), undefined, [])).toEqual([]);
  });
});

describe("replacePostings", () => {
  it("replaces a board's postings: missing ones deleted, others upserted", async () => {
    await adminDb.insert(jobSourceState).values({ source: "remoteok", board: "", robotsHost: "remoteok.com" });
    await replacePostings("remoteok", "", [posting("a"), posting("b")], new Date());
    await replacePostings("remoteok", "", [posting("b", { title: "Renamed Role" }), posting("c")], new Date());
    const rows = await adminDb.select().from(jobPostings).orderBy(jobPostings.externalId);
    expect(rows.map((r) => r.externalId)).toEqual(["b", "c"]);
    expect(rows[0].title).toBe("Renamed Role");
  });

  it("leaves other boards of the same source alone", async () => {
    await adminDb.insert(jobSourceState).values([
      { source: "lever", board: "one", robotsHost: "api.lever.co" },
      { source: "lever", board: "two", robotsHost: "api.lever.co" },
    ]);
    await replacePostings("lever", "one", [posting("l1", { source: "lever", board: "one" })], new Date());
    await replacePostings("lever", "two", [posting("l2", { source: "lever", board: "two" })], new Date());
    await replacePostings("lever", "one", [], new Date());
    const rows = await adminDb.select().from(jobPostings);
    expect(rows.map((r) => r.externalId)).toEqual(["l2"]);
  });

  it("deletes postings over 30 days old during a refresh", async () => {
    await adminDb.insert(jobPostings).values({
      ...posting("old", { source: "lever", board: "gone" }),
      dedupeKey: "x",
      postedAt: new Date(Date.now() - 40 * 86_400_000),
    });
    await refreshSources({ http: countingFetch().http, mode: "fake" });
    const rows = await adminDb.select().from(jobPostings).where(eq(jobPostings.externalId, "old"));
    expect(rows).toHaveLength(0);
  });
});
