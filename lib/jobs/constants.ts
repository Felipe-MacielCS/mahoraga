// Shared by the schema, the search pipeline and the screens
// (specs/004-job-matching). Kept free of server imports so client components
// can use it.

export const JOB_SOURCES = ["greenhouse", "lever", "remoteok", "arbeitnow"] as const;
export type JobSourceId = (typeof JOB_SOURCES)[number];

/** How each source is named to users (Remote OK's terms ask to be named, research.md §R1). */
export const SOURCE_NAMES: Record<JobSourceId, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  remoteok: "Remote OK",
  arbeitnow: "Arbeitnow",
};

export const ROLE_KINDS = ["internship", "part_time", "full_time", "contract"] as const;
export type RoleKind = (typeof ROLE_KINDS)[number];

export const ROLE_KIND_LABELS: Record<RoleKind, string> = {
  internship: "Internship",
  part_time: "Part-time",
  full_time: "Full-time",
  contract: "Contract",
};

export const SEARCH_STATUSES = ["running", "success", "partial", "no_results", "failed", "daily_limit"] as const;
export type SearchStatus = (typeof SEARCH_STATUSES)[number];

export const AI_REVIEW_STATES = ["complete", "partial", "unavailable"] as const;
export type AiReviewState = (typeof AI_REVIEW_STATES)[number];

/** Per-source failure codes (data-model.md §Failure codes). */
export const SOURCE_FAILURE_CODES = ["ROBOTS_DISALLOWED", "UNREACHABLE", "TIMEOUT", "BAD_RESPONSE", "TOO_LARGE", "RATE_LIMITED"] as const;
export type SourceFailureCode = (typeof SOURCE_FAILURE_CODES)[number];

export const JOB_LIMITS = {
  searchesPerDay: 5,
  keptTarget: 20,
  keptMax: 50,
  roundSize: 10,
  maxRounds: 3,
  maxAgeDays: 30,
  descriptionMax: 20_000,
  reviewExcerpt: 900,
  gapsMax: 4,
  gapMax: 120,
  reasonMax: 300,
  titleMax: 300,
  companyMax: 200,
  locationMax: 200,
  urlMax: 2_000,
  preferenceLocationMin: 2,
  preferenceLocationMax: 100,
} as const;

export const JOB_TIMING = {
  budgetMs: 60_000,
  refreshBudgetMs: 25_000,
  requestTimeoutMs: 10_000,
  reviewTimeoutMs: 20_000,
  roundNeedsMs: 15_000,
  /** The longest wait for a per-minute AI limit before retrying a round (only within the budget). */
  quotaWaitMaxMs: 30_000,
  staleAfterMs: 12 * 3600_000,
  robotsTtlMs: 24 * 3600_000,
  runningStaleMs: 120_000,
  minDelayMs: 1_000,
} as const;

export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

export const USER_AGENT = "Mahoraga/1.0 (+https://github.com/Felipe-MacielCS/mahoraga; student job-matching project)";

/** The match level in words, so color is never the only signal (FR-015). */
export function matchLevelWords(value: number): "Strong match" | "Good match" | "Fair match" {
  if (value >= 75) return "Strong match";
  if (value >= 50) return "Good match";
  return "Fair match";
}
