import type { z } from "zod";
import { isResumeErrorCode, type ResumeErrorCode } from "./messages";

// The result every resume action returns (contracts/resume-actions.md).

export type ResumeFailure = { ok: false; code: ResumeErrorCode; field?: string; max?: number; resetsAt?: string };
export type ResumeResult<T = undefined> = { ok: true; data?: T } | ResumeFailure;

export function fail(code: ResumeErrorCode, extra: Omit<ResumeFailure, "ok" | "code"> = {}): ResumeFailure {
  return { ok: false, code, ...extra };
}

/** The first issue as a failure; schema messages are resume error codes. */
export function fromZodError(error: z.ZodError): ResumeFailure {
  const issue = error.issues[0];
  const code = isResumeErrorCode(issue.message) ? issue.message : "UNKNOWN";
  const field = issue.path.length > 0 ? issue.path.map(String).join(".") : undefined;
  const failure = fail(code, field === undefined ? {} : { field });
  if (code === "TOO_LONG" && issue.code === "too_big" && typeof issue.maximum === "number") failure.max = issue.maximum;
  return failure;
}
