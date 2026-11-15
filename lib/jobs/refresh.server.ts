import "server-only";
import { addPostings, claimRefresh, databaseRobotsStore, deleteExpired, recordFailure, replacePostings } from "@/db/queries/job-postings";
import { jobsEnv } from "@/lib/env.server";
import { JOB_SOURCES, JOB_TIMING, type JobSourceId, type SourceFailureCode } from "./constants";
import { createPoliteFetch } from "./fetch.server";
import { boardsFor, SOURCES } from "./sources";
import type { PoliteFetch } from "./types";

// Lazy refresh of the shared cache (research.md §R3): a board is fetched only
// when its last success is over 12 hours old, at most once at a time across
// searches. Hosts run in parallel; boards on one host run one after another
// (PoliteFetch also spaces them). Boards not started within the budget stay
// stale and are fetched by a later search.

export type SourceStatus = "ok" | SourceFailureCode;

export type RefreshOptions = {
  budgetMs?: number;
  http?: PoliteFetch;
  mode?: "live" | "fake";
  now?: () => Date;
};

export type RefreshReport = { status: Record<JobSourceId, SourceStatus>; fetched: number };

export function politeFetchForEnv(): PoliteFetch {
  return createPoliteFetch({ mode: jobsEnv().JOB_SOURCES, robotsStore: databaseRobotsStore() });
}

export async function refreshSources(options: RefreshOptions = {}): Promise<RefreshReport> {
  const mode = options.mode ?? jobsEnv().JOB_SOURCES;
  const http = options.http ?? politeFetchForEnv();
  const now = options.now ?? (() => new Date());
  const deadline = Date.now() + (options.budgetMs ?? JOB_TIMING.refreshBudgetMs);
  let fetched = 0;

  const results = await Promise.all(
    JOB_SOURCES.map(async (id): Promise<[JobSourceId, SourceStatus]> => {
      const source = SOURCES[id];
      let anyOk = false;
      let firstFailure: SourceFailureCode | null = null;
      for (const board of boardsFor(id, mode)) {
        if (Date.now() >= deadline) break;
        if (!(await claimRefresh(id, board.token, source.host, now()))) {
          anyOk = true; // fresh, or being refreshed by another search
          continue;
        }
        fetched += 1;
        const result = await source.fetchBoard(board, http, now());
        if (result.ok) {
          await replacePostings(id, board.token, result.postings, now());
          anyOk = true;
        } else {
          await recordFailure(id, board.token, result.code);
          firstFailure ??= result.code;
        }
      }
      return [id, anyOk || !firstFailure ? "ok" : firstFailure];
    }),
  );
  await deleteExpired(now());
  return { status: Object.fromEntries(results) as Record<JobSourceId, SourceStatus>, fetched };
}

/** Arbeitnow's next page, added to the cache when a search runs out of candidates (research.md §R6). */
export async function fetchArbeitnowPage(page: number, options: { http?: PoliteFetch; now?: () => Date } = {}): Promise<number> {
  const http = options.http ?? politeFetchForEnv();
  const now = options.now ?? (() => new Date());
  const result = await SOURCES.arbeitnow.fetchBoard({ token: "", company: null }, http, now(), page);
  if (!result.ok) return 0;
  await addPostings(result.postings, now());
  return result.postings.length;
}
