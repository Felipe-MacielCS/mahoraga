import { z } from "zod";

// Form validation for the auth flows. Issue messages are ErrorCodes
// (contracts/auth-actions.md); lib/auth/messages.ts maps them to copy.

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export const emailSchema = z
  .string({ error: "INVALID_EMAIL" })
  .transform(normalizeEmail)
  .pipe(z.email({ error: "INVALID_EMAIL" }));

export const passwordSchema = z
  .string({ error: "PASSWORD_TOO_SHORT" })
  .min(8, { error: "PASSWORD_TOO_SHORT" })
  .max(72, { error: "PASSWORD_TOO_LONG" });

export const signUpSchema = z.object({ email: emailSchema, password: passwordSchema });

// Sign-in doesn't apply the length rules: any wrong password gets the same
// generic error (FR-005).
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, { error: "INVALID_CREDENTIALS" }) });

export const resetRequestSchema = z.object({ email: emailSchema });

export const newPasswordSchema = z.object({ password: passwordSchema });
