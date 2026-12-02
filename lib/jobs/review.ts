import type { AiClient } from "@/lib/ai";
import type { ResumeProfile } from "@/lib/resume/profile";
import { stripRefMarkers } from "@/lib/resume/verify";
import type { Candidate, MatchPreferences } from "./candidates";
import { type AiReviewState, JOB_LIMITS, JOB_TIMING } from "./constants";
import { buildReviewInput, type ProfileMatch, type ReviewIndex } from "./review-input";
import { REVIEW_PROMPT } from "./review-prompt";
import { REVIEW_LIMITS, type ReviewAnswer, reviewSchema } from "./review-schema";

// The AI review (research.md §R6, contracts/job-review.md): rounds of 10
// candidates, the checks code applies to every answer (Constitution I), and
// the fallback to code-ranked results when the AI is unavailable (FR-014d).

export type Verdict = { keep: boolean; fit: number | null; matches: ProfileMatch[]; gaps: string[]; reason: string | null };

export type ReviewedJob = Candidate & {
  reviewed: boolean;
  fit: number | null;
  matchLevel: number;
  matches: ProfileMatch[];
  gaps: string[];
  reason: string | null;
};

const REJECTED: Verdict = { keep: false, fit: null, matches: [], gaps: [], reason: null };

/** round((fit / 8) × 100 × 0.7 + codeScore × 0.3) (FR-014c). */
export function matchLevel(fit: number, codeScore: number): number {
  return Math.round((fit / 8) * 100 * 0.7 + codeScore * 0.3);
}

/** fit as an integer 1–8 whatever the model sent (strict mode doesn't enforce ranges). */
export const clampFit = (fit: number) =>
  Number.isFinite(fit) ? Math.min(REVIEW_LIMITS.fitMax, Math.max(REVIEW_LIMITS.fitMin, Math.round(fit))) : REVIEW_LIMITS.fitMin;

const clean = (text: string, max: number) => stripRefMarkers(text).replace(/\s+/g, " ").trim().slice(0, max);

/**
 * One verdict per candidate in the round. Reviews for refs not in the round
 * are ignored; a candidate with no review is rejected; profile refs not in
 * the request are dropped; a keep with no valid profile ref is rejected
 * (FR-014a). Matches carry the profile's own labels, never model text.
 */
export function applyReview(answer: ReviewAnswer, index: ReviewIndex): Map<string, Verdict> {
  const verdicts = new Map<string, Verdict>([...index.candidates.values()].map((id) => [id, REJECTED]));
  const seen = new Set<string>();
  for (const review of answer.reviews) {
    const id = index.candidates.get(review.ref);
    if (!id || seen.has(review.ref)) continue;
    seen.add(review.ref);
    const matches = [...new Set(review.matches)]
      .map((ref) => index.profile.get(ref))
      .filter((m): m is ProfileMatch => m !== undefined)
      .slice(0, REVIEW_LIMITS.matchesMax);
    const keep = review.keep && matches.length > 0;
    verdicts.set(id, {
      keep,
      fit: clampFit(review.fit),
      matches: keep ? matches : [],
      gaps: review.gaps.map((gap) => clean(gap, JOB_LIMITS.gapMax)).filter(Boolean).slice(0, JOB_LIMITS.gapsMax),
      reason: clean(review.reason, JOB_LIMITS.reasonMax) || null,
    });
  }
  return verdicts;
}

export type ReviewOutcome = {
  jobs: ReviewedJob[];
  reviewed: number;
  rejected: number;
  rounds: number;
  aiReview: AiReviewState;
};

type ReviewParams = {
  profile: Pick<ResumeProfile, "skills" | "experience" | "projects" | "education">;
  preferences: MatchPreferences;
  candidates: Candidate[];
  client: AiClient;
  model: string;
  now: Date;
  /** Milliseconds left in the search's budget. */
  timeLeft: () => number;
  /** More candidates when the pool runs out (Arbeitnow's next page); asked once. */
  moreCandidates?: (seenIds: Set<string>) => Promise<Candidate[]>;
  /** Waits before retrying a round the provider rate-limited (injectable for tests). */
  sleep?: (ms: number) => Promise<void>;
};

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const unreviewed = (candidate: Candidate): ReviewedJob => ({
  ...candidate,
  reviewed: false,
  fit: null,
  matchLevel: candidate.codeScore,
  matches: [],
  gaps: [],
  reason: null,
});

export async function reviewCandidates(params: ReviewParams): Promise<ReviewOutcome> {
  const pool = [...params.candidates];
  const kept: ReviewedJob[] = [];
  let next = 0;
  let reviewed = 0;
  let rejected = 0;
  let rounds = 0;
  let askedForMore = false;
  let invalidRound = false;
  let stopped = false;

  while (rounds < JOB_LIMITS.maxRounds && kept.length < JOB_LIMITS.keptTarget) {
    if (next >= pool.length && params.moreCandidates && !askedForMore && params.timeLeft() >= JOB_TIMING.roundNeedsMs) {
      askedForMore = true;
      const seen = new Set(pool.map((candidate) => candidate.id));
      pool.push(...(await params.moreCandidates(seen)).filter((candidate) => !seen.has(candidate.id)));
    }
    if (next >= pool.length) break;
    if (params.timeLeft() < JOB_TIMING.roundNeedsMs) {
      // Nothing reviewed at all: show code-ranked results rather than nothing.
      if (rounds === 0) stopped = true;
      break;
    }

    const round = pool.slice(next, next + JOB_LIMITS.roundSize);
    rounds += 1;
    const { user, index } = buildReviewInput(params.profile, params.preferences, round, params.now);
    const ask = () =>
      params.client.generateJson({
        name: "job_review",
        system: REVIEW_PROMPT,
        user,
        schema: reviewSchema,
        timeoutMs: Math.min(JOB_TIMING.reviewTimeoutMs, Math.max(1_000, params.timeLeft())),
      });
    let answer = await ask();
    // A per-minute limit (Groq's free tier: 8,000 tokens a minute) says how long
    // to wait: wait once and retry the round if the budget still allows a round
    // after the wait. A daily limit asks for far longer and falls through.
    if (
      !answer.ok &&
      answer.code === "QUOTA" &&
      answer.retryAfterMs !== undefined &&
      answer.retryAfterMs <= JOB_TIMING.quotaWaitMaxMs &&
      params.timeLeft() - answer.retryAfterMs >= JOB_TIMING.roundNeedsMs
    ) {
      await (params.sleep ?? realSleep)(answer.retryAfterMs);
      answer = await ask();
    }

    if (!answer.ok) {
      if (answer.code === "INVALID_OUTPUT") {
        // That round's candidates count as rejected; the next round goes on.
        next += round.length;
        rejected += round.length;
        invalidRound = true;
        continue;
      }
      stopped = true;
      break;
    }

    next += round.length;
    reviewed += round.length;
    const verdicts = applyReview(answer.data, index);
    for (const candidate of round) {
      const verdict = verdicts.get(candidate.id) ?? REJECTED;
      if (!verdict.keep || verdict.fit === null) {
        rejected += 1;
        continue;
      }
      kept.push({
        ...candidate,
        reviewed: true,
        fit: verdict.fit,
        matchLevel: matchLevel(verdict.fit, candidate.codeScore),
        matches: verdict.matches,
        gaps: verdict.gaps,
        reason: verdict.reason,
      });
    }
  }

  kept.sort((a, b) => b.matchLevel - a.matchLevel || b.codeScore - a.codeScore);
  let jobs = kept;
  if (stopped) {
    // FR-014d: the best unreviewed candidates by code score fill the list, marked as not reviewed.
    const fill = pool.slice(next).slice(0, Math.max(0, JOB_LIMITS.keptTarget - kept.length)).map(unreviewed);
    jobs = [...kept, ...fill];
  }
  const aiReview: AiReviewState = stopped ? (reviewed > 0 ? "partial" : "unavailable") : invalidRound ? "partial" : "complete";
  return { jobs: jobs.slice(0, JOB_LIMITS.keptMax), reviewed, rejected, rounds, aiReview };
}
