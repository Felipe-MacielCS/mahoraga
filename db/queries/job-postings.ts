import "server-only";
import { and, desc, eq, gte, inArray, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import { JOB_LIMITS, JOB_TIMING, type JobSourceId, type RoleKind, type SourceFailureCode } from "@/lib/jobs/constants";
import { dedupeKey } from "@/lib/jobs/dedupe";
import type { RobotsRecord, RobotsStore } from "@/lib/jobs/fetch.server";
import type { CachedPosting, NormalizedPosting } from "@/lib/jobs/types";
import { adminDb } from "../client";
import { jobPostings, jobSourceState } from "../schema";

// The shared posting cache and per-source state (research.md §R3). Public
// postings and robots.txt files only, never user data. RLS is on with no
// policies, so only these adminDb functions read or write them.

const DAY_MS = 86_400_000;

export type { CachedPosting };

export type SourceState = {
  source: JobSourceId;
  board: string;
  lastSuccessAt: Date | null;
  lastAttemptAt: Date | null;
  lastStatus: string | null;
};

const HOST_SOURCE: Record<string, JobSourceId> = {
  "boards-api.greenhouse.io": "greenhouse",
  "api.lever.co": "lever",
  "remoteok.com": "remoteok",
  "www.arbeitnow.com": "arbeitnow",
};

/** robots.txt per host, kept on the source's `board = ''` row for 24 hours (research.md §R2). */
export function databaseRobotsStore(): RobotsStore {
  return {
    async load(host) {
      const source = HOST_SOURCE[host];
      if (!source) return null;
      const [row] = await adminDb
        .select({ status: jobSourceState.robotsStatus, body: jobSourceState.robotsBody, fetchedAt: jobSourceState.robotsFetchedAt })
        .from(jobSourceState)
        .where(and(eq(jobSourceState.source, source), eq(jobSourceState.board, ""), eq(jobSourceState.robotsHost, host)));
      if (!row?.status || !row.fetchedAt) return null;
      return { status: row.status as RobotsRecord["status"], body: row.body, fetchedAt: row.fetchedAt };
    },
    async save(host, record) {
      const source = HOST_SOURCE[host];
      if (!source) return;
      const values = { robotsStatus: record.status, robotsBody: record.body, robotsFetchedAt: record.fetchedAt, robotsHost: host };
      await adminDb
        .insert(jobSourceState)
        .values({ source, board: "", ...values })
        .onConflictDoUpdate({ target: [jobSourceState.source, jobSourceState.board], set: values });
    },
  };
}

export async function sourceStates(): Promise<SourceState[]> {
  const rows = await adminDb
    .select({
      source: jobSourceState.source,
      board: jobSourceState.board,
      lastSuccessAt: jobSourceState.lastSuccessAt,
      lastAttemptAt: jobSourceState.lastAttemptAt,
      lastStatus: jobSourceState.lastStatus,
    })
    .from(jobSourceState);
  return rows.map((row) => ({ ...row, source: row.source as JobSourceId }));
}

/**
 * Claims the refresh of one board: true when this caller should fetch it.
 * False when it was refreshed in the last 12 hours or another search claimed
 * it in the last minute, so two searches at once cause one fetch.
 */
export async function claimRefresh(source: JobSourceId, board: string, host: string, now: Date): Promise<boolean> {
  await adminDb.insert(jobSourceState).values({ source, board, robotsHost: host }).onConflictDoNothing();
  const staleBefore = new Date(now.getTime() - JOB_TIMING.staleAfterMs);
  const claimedBefore = new Date(now.getTime() - 60_000);
  const claimed = await adminDb
    .update(jobSourceState)
    .set({ lastAttemptAt: now })
    .where(
      and(
        eq(jobSourceState.source, source),
        eq(jobSourceState.board, board),
        or(isNull(jobSourceState.lastSuccessAt), lt(jobSourceState.lastSuccessAt, staleBefore)),
        or(isNull(jobSourceState.lastAttemptAt), lt(jobSourceState.lastAttemptAt, claimedBefore)),
      ),
    )
    .returning({ source: jobSourceState.source });
  return claimed.length > 0;
}

const boardIs = (board: string | null) => (board === null ? isNull(jobPostings.board) : eq(jobPostings.board, board));

/**
 * After a successful fetch: the board's postings become exactly `postings`
 * (missing ones deleted, the rest upserted by (source, external_id)), and the
 * board is marked fresh.
 */
export async function replacePostings(source: JobSourceId, board: string, postings: NormalizedPosting[], now: Date): Promise<void> {
  const boardValue = board === "" ? null : board;
  await adminDb.transaction(async (tx) => {
    const ids = postings.map((posting) => posting.externalId);
    await tx
      .delete(jobPostings)
      .where(and(eq(jobPostings.source, source), boardIs(boardValue), ids.length > 0 ? notInArray(jobPostings.externalId, ids) : undefined));
    for (let i = 0; i < postings.length; i += 200) {
      const rows = postings.slice(i, i + 200).map((posting) => ({
        ...posting,
        board: boardValue,
        dedupeKey: dedupeKey(posting),
        fetchedAt: now,
      }));
      await tx
        .insert(jobPostings)
        .values(rows)
        .onConflictDoUpdate({
          target: [jobPostings.source, jobPostings.externalId],
          set: {
            board: sql`excluded.board`,
            dedupeKey: sql`excluded.dedupe_key`,
            title: sql`excluded.title`,
            company: sql`excluded.company`,
            location: sql`excluded.location`,
            remote: sql`excluded.remote`,
            roleKind: sql`excluded.role_kind`,
            postedAt: sql`excluded.posted_at`,
            url: sql`excluded.url`,
            description: sql`excluded.description`,
            fetchedAt: sql`excluded.fetched_at`,
          },
        });
    }
    await tx
      .update(jobSourceState)
      .set({ lastSuccessAt: now, lastStatus: "ok" })
      .where(and(eq(jobSourceState.source, source), eq(jobSourceState.board, board)));
  });
}

/** Adds postings without replacing the board (Arbeitnow's extra page, research.md §R6). */
export async function addPostings(postings: NormalizedPosting[], now: Date): Promise<void> {
  if (postings.length === 0) return;
  await adminDb
    .insert(jobPostings)
    .values(postings.map((posting) => ({ ...posting, dedupeKey: dedupeKey(posting), fetchedAt: now })))
    .onConflictDoNothing();
}

/** A failed fetch keeps the old postings and records the code. */
export async function recordFailure(source: JobSourceId, board: string, code: SourceFailureCode): Promise<void> {
  await adminDb
    .update(jobSourceState)
    .set({ lastStatus: code })
    .where(and(eq(jobSourceState.source, source), eq(jobSourceState.board, board)));
}

export async function deleteExpired(now: Date): Promise<void> {
  await adminDb.delete(jobPostings).where(lt(jobPostings.postedAt, new Date(now.getTime() - JOB_LIMITS.maxAgeDays * DAY_MS)));
}

/** Every cached posting published in the last 30 days, newest first. */
/**
 * Cached postings under 30 days old. With `boards`, only postings from those
 * (source, board) pairs: a board no longer configured (a company dropped from
 * companies.ts, or a test board left in a shared database) is never shown.
 */
export async function freshPostings(
  now: Date,
  sources?: JobSourceId[],
  boards?: { source: JobSourceId; board: string }[],
): Promise<CachedPosting[]> {
  if (boards?.length === 0) return [];
  const rows = await adminDb
    .select()
    .from(jobPostings)
    .where(
      and(
        gte(jobPostings.postedAt, new Date(now.getTime() - JOB_LIMITS.maxAgeDays * DAY_MS)),
        sources ? inArray(jobPostings.source, sources) : undefined,
        boards ? or(...boards.map((b) => and(eq(jobPostings.source, b.source), boardIs(b.board === "" ? null : b.board)))) : undefined,
      ),
    )
    .orderBy(desc(jobPostings.postedAt));
  return rows.map((row) => ({
    id: row.id,
    dedupeKey: row.dedupeKey,
    source: row.source as JobSourceId,
    board: row.board,
    externalId: row.externalId,
    title: row.title,
    company: row.company,
    location: row.location,
    remote: row.remote,
    roleKind: row.roleKind as RoleKind | null,
    postedAt: row.postedAt,
    url: row.url,
    description: row.description,
  }));
}
