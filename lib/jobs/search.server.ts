import "server-only";
import { withRls } from "@/db/client";
import { freshPostings } from "@/db/queries/job-postings";
import { finishSearch, getPreferences, hiddenJobs, isHidden, startSearch, storeFoundJobs } from "@/db/queries/jobs";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { getAiClient } from "@/lib/ai";
import { jobsEnv } from "@/lib/env.server";
import type { ResumeProfile } from "@/lib/resume/profile";
import { buildTerms, type Candidate, findCandidates } from "./candidates";
import { JOB_SOURCES, JOB_TIMING, type SearchStatus } from "./constants";
import { fetchArbeitnowPage, politeFetchForEnv, refreshSources } from "./refresh.server";
import { jobFail, type JobResult } from "./result";
import { reviewCandidates } from "./review";
import { activeBoards } from "./sources";
import type { PoliteFetch } from "./types";

// The whole search (research.md §R7, contracts/job-actions.md §findJobs):
// profile check, one-at-a-time and daily-limit check, cache refresh,
// candidates in code, AI review rounds, storage. Logs only codes, counts and
// durations, never profile content, posting text or AI answers.

/** FR-002: something to search with. */
export function canSearch(profile: Pick<ResumeProfile, "setupComplete" | "skills" | "experience" | "projects">): boolean {
  return profile.setupComplete && (profile.skills.length > 0 || profile.experience.length > 0 || profile.projects.length > 0);
}

export type SearchDone = { searchId: string; kept: number; status: SearchStatus };

export async function runSearch(
  user: { id: string },
  accessToken: string,
  deps: { http?: PoliteFetch } = {},
): Promise<JobResult<SearchDone>> {
  const { profile, preferences, hidden } = await withRls(accessToken, async (tx) => ({
    profile: await loadProfileForResume(tx),
    preferences: await getPreferences(tx),
    // FR-029/FR-030: jobs with a saved resume and discarded jobs are left out before the AI review, so it never spends quota on them.
    hidden: await hiddenJobs(tx),
  }));
  if (!canSearch(profile)) return jobFail("PROFILE_INCOMPLETE");

  const started = await startSearch(user.id, preferences);
  if (!started.ok) return started.code === "DAILY_LIMIT" ? jobFail("DAILY_LIMIT", { resetsAt: started.resetsAt }) : jobFail("SEARCH_RUNNING");
  const searchId = started.searchId;

  const t0 = Date.now();
  const timeLeft = () => JOB_TIMING.budgetMs - (Date.now() - t0);
  const terms = buildTerms(profile).map((term) => term.text);
  const base = { terms, candidatesFound: 0, reviewed: 0, kept: 0, rejected: 0, rounds: 0, model: null };

  try {
    const http = deps.http ?? politeFetchForEnv();
    const refresh = await refreshSources({ http, budgetMs: Math.min(JOB_TIMING.refreshBudgetMs, timeLeft() - JOB_TIMING.roundNeedsMs) });
    const sourceStatus = refresh.status;
    const now = new Date();
    const boards = activeBoards(jobsEnv().JOB_SOURCES);
    const postings = await freshPostings(now, undefined, boards);
    const allFailed = JOB_SOURCES.every((source) => sourceStatus[source] !== "ok");

    if (allFailed && postings.length === 0) {
      await finishSearch(searchId, user.id, { ...base, status: "failed", sourceStatus, aiReview: "unavailable" });
      console.info("job search failed", { code: "ALL_SOURCES_FAILED", ms: Date.now() - t0 });
      return jobFail("ALL_SOURCES_FAILED");
    }

    // Hidden jobs go after de-duplication, so another source's copy of a hidden job is gone too.
    const visible = (list: Candidate[]) => list.filter((candidate) => !isHidden(hidden, candidate));
    const candidates = visible(findCandidates(postings, profile, preferences, now));
    const { client, model } = await getAiClient({ model: jobsEnv().JOBS_AI_MODEL });
    const moreCandidates = async (seen: Set<string>): Promise<Candidate[]> => {
      if (sourceStatus.arbeitnow !== "ok" || (await fetchArbeitnowPage(2, { http })) === 0) return [];
      return visible(findCandidates(await freshPostings(new Date(), ["arbeitnow"], boards), profile, preferences, now)).filter((c) => !seen.has(c.id));
    };
    const outcome =
      candidates.length === 0
        ? { jobs: [], reviewed: 0, rejected: 0, rounds: 0, aiReview: "complete" as const }
        : await reviewCandidates({ profile, preferences, candidates, client, model, now, timeLeft, moreCandidates });

    await storeFoundJobs(user.id, searchId, outcome.jobs);
    const anyFailed = JOB_SOURCES.some((source) => sourceStatus[source] !== "ok");
    const status: SearchStatus =
      outcome.jobs.length === 0 ? "no_results" : anyFailed || outcome.aiReview !== "complete" ? "partial" : "success";
    await finishSearch(searchId, user.id, {
      ...base,
      status,
      sourceStatus,
      candidatesFound: candidates.length,
      reviewed: outcome.reviewed,
      kept: outcome.jobs.length,
      rejected: outcome.rejected,
      rounds: outcome.rounds,
      aiReview: outcome.aiReview,
      model: outcome.rounds > 0 ? model : null,
    });
    console.info("job search finished", {
      status,
      candidates: candidates.length,
      reviewed: outcome.reviewed,
      kept: outcome.jobs.length,
      rounds: outcome.rounds,
      fetched: refresh.fetched,
      ms: Date.now() - t0,
    });
    return { ok: true, data: { searchId, kept: outcome.jobs.length, status } };
  } catch (error) {
    console.error("job search failed", error instanceof Error ? error.name : typeof error);
    await finishSearch(searchId, user.id, { ...base, status: "failed", sourceStatus: {}, aiReview: "unavailable" }).catch(() => undefined);
    return jobFail("UNKNOWN");
  }
}
