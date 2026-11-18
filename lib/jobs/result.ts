// The result every job action returns (contracts/job-actions.md), like 002 and 003.

export const JOB_ERROR_CODES = [
  "PROFILE_INCOMPLETE",
  "SEARCH_RUNNING",
  "DAILY_LIMIT",
  "ALL_SOURCES_FAILED",
  "NOT_FOUND",
  "DESCRIPTION_UNUSABLE",
  "INVALID_PREFERENCES",
  "UNKNOWN",
] as const;

export type JobErrorCode = (typeof JOB_ERROR_CODES)[number];

export type JobFailure = {
  ok: false;
  code: JobErrorCode;
  resetsAt?: string;
  reason?: "TOO_SHORT" | "TOO_LONG";
  fieldErrors?: Partial<Record<"location" | "roleKinds", string>>;
};

export type JobResult<T = null> = { ok: true; data: T } | JobFailure;

export function jobFail(code: JobErrorCode, extra: Omit<JobFailure, "ok" | "code"> = {}): JobFailure {
  return { ok: false, code, ...extra };
}
