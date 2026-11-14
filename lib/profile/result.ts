import type { z } from "zod";
import { isProfileErrorCode, type ProfileErrorCode } from "./messages";

// The result every profile action returns (contracts/profile-actions.md).
// `field` is the form field name ("title", "accomplishments.1.text");
// `max` is the length limit, set with TOO_LONG.

export type ProfileFailure = { ok: false; code: ProfileErrorCode; field?: string; max?: number };
export type ProfileResult<T = undefined> = { ok: true; data?: T } | ProfileFailure;

export function ok(): { ok: true };
export function ok<T>(data: T): { ok: true; data: T };
export function ok<T>(data?: T) {
  return data === undefined ? { ok: true as const } : { ok: true as const, data };
}

export function fail(code: ProfileErrorCode, field?: string): ProfileFailure {
  return field === undefined ? { ok: false, code } : { ok: false, code, field };
}

/**
 * The first issue as a failure. Schema messages are profile error codes (as in
 * lib/auth/schemas.ts); anything else, such as a type mismatch from a tampered
 * request, becomes UNKNOWN.
 */
export function fromZodError(error: z.ZodError): ProfileFailure {
  const issue = error.issues[0];
  const code = isProfileErrorCode(issue.message) ? issue.message : "UNKNOWN";
  const field = issue.path.length > 0 ? issue.path.map(String).join(".") : undefined;
  const failure = fail(code, field);
  if (code === "TOO_LONG" && issue.code === "too_big" && typeof issue.maximum === "number") {
    failure.max = issue.maximum;
  }
  return failure;
}
