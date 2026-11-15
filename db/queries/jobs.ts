import "server-only";
import { and, asc, count, desc, eq, gte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import {
  type AiReviewState,
  JOB_LIMITS,
  JOB_TIMING,
  type JobSourceId,
  type RoleKind,
  type SearchStatus,
  type SourceFailureCode,
} from "@/lib/jobs/constants";
import type { ReviewedJob } from "@/lib/jobs/review";
import type { ProfileMatch } from "@/lib/jobs/review-input";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/jobs/schemas";
import { adminDb, type Tx } from "../client";
import { foundJobs, jobPreferences, jobSearches } from "../schema";
import { nextUtcMidnight } from "./generation-events";

// Job preferences, searches and found jobs (contracts/job-actions.md §Queries).
// Reads and preference writes run in the caller's withRls transaction.
// Searches and found jobs are written only by the named adminDb functions
// here, with the user id from getUserSession() (data-model.md): users can't
// reset their daily usage or insert jobs the AI never reviewed.

const startOfUtcDay = sql`date_trunc('day', now() at time zone 'utc') at time zone 'utc'`;

// ---------------------------------------------------------------- preferences

export async function getPreferences(tx: Tx): Promise<Preferences> {
  const [row] = await tx.select().from(jobPreferences).limit(1);
  if (!row) return DEFAULT_PREFERENCES;
  return {
    location: row.location,
    includeRemote: row.includeRemote,
    remoteOnly: row.remoteOnly,
    roleKinds: row.roleKinds.filter((kind): kind is RoleKind => ["internship", "part_time", "full_time", "contract"].includes(kind)),
  };
}

/** Saves the signed-in user's preferences (owner insert and update policies). */
export async function upsertPreferences(tx: Tx, values: Preferences): Promise<void> {
  const set = { ...values, updatedAt: new Date() };
  await tx.insert(jobPreferences).values(set).onConflictDoUpdate({ target: jobPreferences.userId, set });
}

// ---------------------------------------------------------------- searches

export type StartResult = { ok: true; searchId: string } | { ok: false; code: "SEARCH_RUNNING" } | { ok: false; code: "DAILY_LIMIT"; resetsAt: string };

/**
 * Under a per-user lock: refuses while a search started under 2 minutes ago
 * is still running, or when 5 counted searches ran today (recording a
 * `daily_limit` row that doesn't count); otherwise records a `running` search.
 */
export async function startSearch(userId: string, preferences: Preferences, limit: number = JOB_LIMITS.searchesPerDay): Promise<StartResult> {
  return adminDb.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}::text, 4))`);
    const runningSince = new Date(Date.now() - JOB_TIMING.runningStaleMs);
    const [running] = await tx
      .select({ id: jobSearches.id })
      .from(jobSearches)
      .where(and(eq(jobSearches.userId, userId), eq(jobSearches.status, "running"), gte(jobSearches.startedAt, runningSince)))
      .limit(1);
    if (running) return { ok: false, code: "SEARCH_RUNNING" };

    const [{ used }] = await tx
      .select({ used: count() })
      .from(jobSearches)
      .where(and(eq(jobSearches.userId, userId), eq(jobSearches.countsTowardLimit, true), gte(jobSearches.startedAt, startOfUtcDay)));
    if (used >= limit) {
      await tx.insert(jobSearches).values({ userId, status: "daily_limit", countsTowardLimit: false, finishedAt: new Date(), preferences });
      return { ok: false, code: "DAILY_LIMIT", resetsAt: nextUtcMidnight() };
    }
    const [row] = await tx
      .insert(jobSearches)
      .values({ userId, status: "running", countsTowardLimit: true, preferences })
      .returning({ id: jobSearches.id });
    return { ok: true, searchId: row.id };
  });
}

export type FinishDetails = {
  status: Exclude<SearchStatus, "running" | "daily_limit">;
  terms: string[];
  sourceStatus: Partial<Record<JobSourceId, "ok" | SourceFailureCode>>;
  candidatesFound: number;
  reviewed: number;
  kept: number;
  rejected: number;
  rounds: number;
  aiReview: AiReviewState;
  model: string | null;
};

/** Records how a search ended. A search where every source failed doesn't count (FR-011). */
export async function finishSearch(searchId: string, userId: string, details: FinishDetails): Promise<void> {
  await adminDb
    .update(jobSearches)
    .set({ ...details, countsTowardLimit: details.status !== "failed", finishedAt: new Date() })
    .where(and(eq(jobSearches.id, searchId), eq(jobSearches.userId, userId)));
}

/** Stores a search's kept jobs and deletes the user's jobs from earlier searches, in one transaction (FR-018). */
export async function storeFoundJobs(userId: string, searchId: string, jobs: readonly ReviewedJob[]): Promise<void> {
  await adminDb.transaction(async (tx) => {
    await tx.delete(foundJobs).where(and(eq(foundJobs.userId, userId), ne(foundJobs.searchId, searchId)));
    if (jobs.length === 0) return;
    await tx.insert(foundJobs).values(
      jobs.map((job, i) => ({
        userId,
        searchId,
        rank: i + 1,
        source: job.source,
        externalId: job.externalId,
        title: job.title,
        company: job.company,
        location: job.location,
        remote: job.remote,
        roleKind: job.roleKind,
        postedAt: job.postedAt,
        url: job.url,
        description: job.description,
        codeScore: job.codeScore,
        fit: job.fit,
        matchLevel: Math.max(0, Math.min(100, job.matchLevel)),
        matches: job.matches,
        gaps: job.gaps,
        reason: job.reason,
        reviewed: job.reviewed,
      })),
    );
  });
}

// ---------------------------------------------------------------- reads (withRls)

const matchesSchema = z.array(z.object({ kind: z.enum(["skill", "experience", "project", "education"]), id: z.string(), label: z.string() }));
const gapsSchema = z.array(z.string());
const sourceStatusSchema = z.record(z.string(), z.string());

export type FoundJob = {
  id: string;
  rank: number;
  source: JobSourceId;
  title: string;
  company: string;
  location: string | null;
  remote: boolean;
  roleKind: RoleKind | null;
  postedAt: Date;
  url: string;
  description: string;
  codeScore: number;
  fit: number | null;
  matchLevel: number;
  matches: ProfileMatch[];
  gaps: string[];
  reason: string | null;
  reviewed: boolean;
};

export type SearchSummary = {
  id: string;
  status: SearchStatus;
  startedAt: Date;
  finishedAt: Date | null;
  sourceStatus: Partial<Record<JobSourceId, "ok" | SourceFailureCode>>;
  kept: number;
  aiReview: AiReviewState;
};

function toFoundJob(row: typeof foundJobs.$inferSelect): FoundJob {
  return {
    id: row.id,
    rank: row.rank,
    source: row.source as JobSourceId,
    title: row.title,
    company: row.company,
    location: row.location,
    remote: row.remote,
    roleKind: row.roleKind as RoleKind | null,
    postedAt: row.postedAt,
    url: row.url,
    description: row.description,
    codeScore: row.codeScore,
    fit: row.fit,
    matchLevel: row.matchLevel,
    matches: matchesSchema.catch([]).parse(row.matches),
    gaps: gapsSchema.catch([]).parse(row.gaps),
    reason: row.reason,
    reviewed: row.reviewed,
  };
}

/**
 * The user's last search (not counting daily-limit refusals) and the jobs
 * they have, ranked. Only one search's jobs exist at a time; when the last
 * search failed, the previous results stay (edge case "every source down").
 * A search still `running` after 2 minutes is reported as failed.
 */
export async function latestSearch(tx: Tx): Promise<{ search: SearchSummary | null; jobs: FoundJob[] }> {
  const [row] = await tx
    .select()
    .from(jobSearches)
    .where(ne(jobSearches.status, "daily_limit"))
    .orderBy(desc(jobSearches.startedAt))
    .limit(1);
  const jobs = (await tx.select().from(foundJobs).orderBy(asc(foundJobs.rank))).map(toFoundJob);
  if (!row) return { search: null, jobs };
  const stale = row.status === "running" && Date.now() - row.startedAt.getTime() > JOB_TIMING.runningStaleMs;
  return {
    search: {
      id: row.id,
      status: stale ? "failed" : (row.status as SearchStatus),
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
      sourceStatus: sourceStatusSchema.catch({}).parse(row.sourceStatus) as SearchSummary["sourceStatus"],
      kept: row.kept,
      aiReview: row.aiReview as AiReviewState,
    },
    jobs,
  };
}

const isUuid = (value: string) => z.uuid().safeParse(value).success;

/** One of the signed-in user's found jobs; null when missing, another user's, or from a replaced search (FR-022). */
export async function getFoundJob(tx: Tx, id: string): Promise<FoundJob | null> {
  if (!isUuid(id)) return null;
  const [row] = await tx.select().from(foundJobs).where(eq(foundJobs.id, id)).limit(1);
  return row ? toFoundJob(row) : null;
}

/** For "Searches left today" (read under RLS). */
export async function searchesLeftToday(tx: Tx, limit: number = JOB_LIMITS.searchesPerDay): Promise<number> {
  const [{ used }] = await tx
    .select({ used: count() })
    .from(jobSearches)
    .where(and(eq(jobSearches.countsTowardLimit, true), gte(jobSearches.startedAt, startOfUtcDay)));
  return Math.max(0, limit - used);
}
