// Error codes and user-facing copy for the auth flows (contracts/auth-actions.md).
// Voice: sentence case, direct, no exclamation marks (design/README.md).

export type ErrorCode =
  | "INVALID_EMAIL"
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_TOO_LONG"
  | "EMAIL_IN_USE"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "LINK_INVALID"
  | "SAME_PASSWORD"
  | "UNKNOWN";

export type FormField = "email" | "password";

export type ActionResult =
  | { ok: true }
  | { ok: false; code: ErrorCode; field?: FormField };

export const errorMessages: Record<ErrorCode, string> = {
  INVALID_EMAIL: "Enter a valid email address.",
  PASSWORD_TOO_SHORT: "Password must be at least 8 characters.",
  PASSWORD_TOO_LONG: "Password must be 72 characters or fewer.",
  EMAIL_IN_USE: "An account already uses this email. Sign in, continue with Google, or reset your password.",
  INVALID_CREDENTIALS: "Email or password is incorrect.",
  RATE_LIMITED: "Too many attempts. Try again in 15 minutes or reset your password.",
  LINK_INVALID: "This reset link is no longer valid. Request a new one.",
  SAME_PASSWORD: "Choose a password you have not used for this account.",
  UNKNOWN: "Something went wrong. Try again in a moment.",
};

export type Notice = "google_cancelled" | "google_unavailable" | "signed_out";

export const noticeMessages: Record<Notice, string> = {
  google_cancelled: "Sign-in was cancelled.",
  google_unavailable: "Google sign-in is unavailable right now. Email sign-in still works.",
  signed_out: "You are signed out.",
};

export const RESET_CONFIRMATION =
  "If an account uses this email, a reset link is on its way. It can take a few minutes; you can request another if it does not arrive.";

export function isNotice(value: unknown): value is Notice {
  return typeof value === "string" && value in noticeMessages;
}
