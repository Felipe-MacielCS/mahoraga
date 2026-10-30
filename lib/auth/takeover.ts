// Pure rules for a Google sign-in that lands on an existing account (FR-011).
// Supabase links Google to the account with the same email; the app then
// decides whether that account's password may keep working.

export type GoogleCallbackAction = "takeover" | "link" | "none";

export function decideGoogleCallback(flags: { passwordSet: boolean; emailVerified: boolean }): GoogleCallbackAction {
  if (!flags.passwordSet) return "none";
  // A password whose inbox was never proven may belong to someone else.
  return flags.emailVerified ? "link" : "takeover";
}

/**
 * 48 random bytes as 64 base64url characters: replaces a password nobody
 * should know, and stays within the 72-character password limit.
 */
export function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(48));
  return Buffer.from(bytes).toString("base64url");
}
