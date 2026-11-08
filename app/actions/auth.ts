"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { claimFirstSignIn, consumePasswordReset, getAuthFlags, hasPasswordByEmail, markPasswordSet } from "@/db/queries/users";
import type { ErrorCode, FormField } from "@/lib/auth/messages";
import { clearRateLimit, hitRateLimit } from "@/lib/auth/rate-limit";
import { postSignInDestination } from "@/lib/auth/routing";
import { newPasswordSchema, resetRequestSchema, signInSchema, signUpSchema } from "@/lib/auth/schemas";
import { hasOpenResetWindow } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

// Server Actions for the auth flows (contracts/auth-actions.md). Each returns a
// failure state for the form or redirects; redirect() throws, so it is never
// called inside try/catch.

export type AuthFormState = {
  code: ErrorCode;
  field?: FormField;
  /** Echoed back so the email field keeps its value after an error. */
  email: string;
} | null;

const SIGN_IN_LIMIT = { max: 5, windowSeconds: 15 * 60 };
const RESET_LIMIT = { max: 3, windowSeconds: 60 * 60 };

function firstIssue(error: z.ZodError, email: string): AuthFormState {
  const issue = error.issues[0];
  const field = issue.path[0];
  return {
    code: issue.message as ErrorCode,
    field: field === "email" || field === "password" ? field : undefined,
    email,
  };
}

/**
 * Records the first sign-in, then picks the landing page from profile setup
 * completion (FR-019/FR-020 as changed by feature 002). Reads the flag under
 * RLS with the new session's token.
 */
async function destinationAfterSignIn(userId: string, accessToken: string) {
  await claimFirstSignIn(userId);
  const flags = await getAuthFlags(accessToken);
  return postSignInDestination(flags?.profileSetupComplete ?? false);
}

function formValues(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");
  return {
    email: typeof email === "string" ? email : "",
    password: typeof password === "string" ? password : "",
  };
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = formValues(formData);
  const parsed = signUpSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error, values.email);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp(parsed.data);
  if (error) {
    const code: ErrorCode =
      error.code === "user_already_exists" || error.code === "email_exists"
        ? "EMAIL_IN_USE"
        : error.code === "weak_password"
          ? "PASSWORD_TOO_SHORT"
          : "UNKNOWN";
    return { code, field: code === "PASSWORD_TOO_SHORT" ? "password" : undefined, email: values.email };
  }
  if (!data.user || !data.session) return { code: "UNKNOWN", email: values.email };

  await markPasswordSet(data.user.id);
  redirect(await destinationAfterSignIn(data.user.id, data.session.access_token));
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = formValues(formData);
  const parsed = signInSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error, values.email);
  const { email, password } = parsed.data;

  // Every attempt counts; a successful sign-in clears the counter (FR-008).
  const limitKey = `signin:${email}`;
  if (!(await hitRateLimit(limitKey, SIGN_IN_LIMIT.max, SIGN_IN_LIMIT.windowSeconds))) {
    return { code: "RATE_LIMITED", email: values.email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  // Same error for a wrong password and an unknown email (FR-005).
  if (error || !data.user || !data.session) return { code: "INVALID_CREDENTIALS", email: values.email };

  await clearRateLimit(limitKey);
  redirect(await destinationAfterSignIn(data.user.id, data.session.access_token));
}

async function requestOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

export type ResetRequestState = { sent: true } | NonNullable<AuthFormState> | null;

/**
 * Sends a reset link when allowed. The reply is the same whether the email has
 * an account, has only Google, is rate limited, or the email failed to send,
 * so it never reveals which addresses exist (FR-014, FR-015, FR-017).
 */
export async function requestReset(_prev: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  const values = formValues(formData);
  const parsed = resetRequestSchema.safeParse({ email: values.email });
  if (!parsed.success) return firstIssue(parsed.error, values.email);
  const { email } = parsed.data;

  const allowed = await hitRateLimit(`reset:${email}`, RESET_LIMIT.max, RESET_LIMIT.windowSeconds);
  if (allowed && (await hasPasswordByEmail(email))) {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    // Logged without the address; the user still sees the generic reply.
    if (error) console.error("reset email not sent", error.code ?? error.status);
  }
  return { sent: true };
}

/**
 * Saves a new password. Requires an open reset window from /auth/confirm, so
 * a normal session can never set a password (FR-017). The window is closed
 * only after the password is saved, so a rejected password can be retried.
 */
export async function setNewPassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = newPasswordSchema.safeParse({ password: formValues(formData).password });
  if (!parsed.success) return firstIssue(parsed.error, "");

  if (!(await hasOpenResetWindow())) return { code: "LINK_INVALID", email: "" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error || !data.user) {
    const code: ErrorCode = error?.code === "same_password" ? "SAME_PASSWORD" : error?.code === "weak_password" ? "PASSWORD_TOO_SHORT" : "UNKNOWN";
    return { code, field: code === "UNKNOWN" ? undefined : "password", email: "" };
  }

  if (!(await consumePasswordReset(data.user.id))) return { code: "LINK_INVALID", email: "" };
  // FR-016: the old password is gone; end every other session too.
  await supabase.auth.signOut({ scope: "others" });
  await markPasswordSet(data.user.id);
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return { code: "UNKNOWN", email: "" };
  redirect(await destinationAfterSignIn(data.user.id, sessionData.session.access_token));
}

/** Ends the session in this browser only and returns to the landing page (FR-024). */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

/** Starts Google sign-in; Google sends the user back to /auth/callback. */
export async function signInWithGoogle(): Promise<null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await requestOrigin()}/auth/callback` },
  });
  if (error || !data.url) redirect("/?notice=google_unavailable");
  redirect(data.url);
}
