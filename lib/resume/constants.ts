// Shared by the schema, the pipeline and the screens (specs/003-resume-tailoring).
// Kept free of server imports so client components can use it.

export const RESUME_STATUSES = ["unsaved", "saved"] as const;
export type ResumeStatus = (typeof RESUME_STATUSES)[number];

export const GENERATION_OUTCOMES = [
  "started",
  "success",
  "rejected",
  "invalid_output",
  "unavailable",
  "timeout",
  "quota",
  "daily_limit",
] as const;
export type GenerationOutcome = (typeof GENERATION_OUTCOMES)[number];

/** Outcomes that count toward the daily limit: the AI did the work (research.md §R9). */
export const COUNTED_OUTCOMES: readonly GenerationOutcome[] = ["started", "success", "rejected", "invalid_output"];

/** Why the verifier rejected a bullet or summary sentence (research.md §R4). */
export const REJECTION_REASONS = [
  "NO_SOURCE",
  "UNKNOWN_SOURCE",
  "MIXED_ENTRIES",
  "NUMBER_NOT_IN_SOURCE",
  "PRONOUN",
  "VERB_REPEATED",
  "TOO_LONG",
  "TERM_NOT_IN_PROFILE",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const TAILOR_LIMITS = {
  jobDescriptionMin: 200,
  jobDescriptionMax: 15_000,
  companyMax: 200,
  jobTitleMax: 200,
  savedResumes: 100,
  generationsPerDay: 20,
  bulletMax: 250,
} as const;

/** Time limits for one generation (research.md §R9). */
export const TAILOR_TIMING = {
  callTimeoutMs: 45_000,
  budgetMs: 60_000,
  retryNeedsMs: 15_000,
} as const;

/** Requirement categories the profile can't record, reported as "not checked" (FR-026). */
export const NOT_CHECKED_CATEGORIES = ["certification", "license", "work_authorization", "clearance", "location"] as const;
export type NotCheckedCategory = (typeof NOT_CHECKED_CATEGORIES)[number];

export const TAILOR_DRAFT_KEY = "tailor";
