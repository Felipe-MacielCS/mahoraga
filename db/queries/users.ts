import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import { normalizeEmail } from "@/lib/auth/schemas";
import { adminDb, withRls } from "../client";
import { users } from "../schema";

// Named service operations on public.users (data-model.md). These use the
// privileged connection, so each one is scoped to a single user id that the
// caller obtained from a verified session.

/** Marks the first-ever sign-in. True only for the call that set it. */
export async function claimFirstSignIn(userId: string): Promise<boolean> {
  const rows = await adminDb
    .update(users)
    .set({ firstSignedInAt: new Date() })
    .where(and(eq(users.id, userId), isNull(users.firstSignedInAt)))
    .returning({ id: users.id });
  return rows.length > 0;
}

export async function markPasswordSet(userId: string): Promise<void> {
  await adminDb.update(users).set({ passwordSet: true }).where(eq(users.id, userId));
}

/**
 * Marks profile setup as finished (feature 002, FR-011), so sign-ins go to the
 * dashboard. The only privileged write in feature 002: users has no update
 * policy, so this uses adminDb. `userId` must come from getUserSession(), never
 * from the browser (002 data-model.md, Server operations).
 */
export async function markProfileSetupComplete(userId: string): Promise<void> {
  await adminDb.update(users).set({ profileSetupComplete: true }).where(eq(users.id, userId));
}

export type AuthFlags = {
  passwordSet: boolean;
  emailVerified: boolean;
  firstSignedInAt: Date | null;
  passwordResetUntil: Date | null;
  /** Drives post-sign-in routing (feature 002, FR-012b). */
  profileSetupComplete: boolean;
};

/** The signed-in user's own flags, read under RLS. Null if the row is missing. */
export async function getAuthFlags(accessToken: string): Promise<AuthFlags | null> {
  const [row] = await withRls(accessToken, (tx) =>
    tx
      .select({
        passwordSet: users.passwordSet,
        emailVerified: users.emailVerified,
        firstSignedInAt: users.firstSignedInAt,
        passwordResetUntil: users.passwordResetUntil,
        profileSetupComplete: users.profileSetupComplete,
      })
      .from(users),
  );
  return row ?? null;
}

export async function completeTakeover(userId: string): Promise<void> {
  await adminDb.update(users).set({ passwordSet: false }).where(eq(users.id, userId));
}

/** Whether the account using this email has an app password (FR-017). False if none. */
export async function hasPasswordByEmail(email: string): Promise<boolean> {
  // Both tables are named "users", so the auth side needs an alias.
  const authUser = alias(authUsers, "auth_user");
  const [row] = await adminDb
    .select({ passwordSet: users.passwordSet })
    .from(users)
    .innerJoin(authUser, eq(authUser.id, users.id))
    .where(eq(sql`lower(${authUser.email})`, normalizeEmail(email)));
  return row?.passwordSet ?? false;
}

const RESET_WINDOW_MINUTES = 15;

/**
 * Called only by /auth/confirm after the reset link is verified: the inbox is
 * proven (email verified) and a short window opens for setting a password.
 */
export async function startPasswordReset(userId: string): Promise<void> {
  await adminDb
    .update(users)
    .set({
      emailVerified: true,
      passwordResetUntil: sql`now() + make_interval(mins => ${RESET_WINDOW_MINUTES})`,
    })
    .where(eq(users.id, userId));
}

/** Closes the reset window. True only if one was open, so it is single-use. */
export async function consumePasswordReset(userId: string): Promise<boolean> {
  const rows = await adminDb
    .update(users)
    .set({ passwordResetUntil: null })
    .where(and(eq(users.id, userId), gt(users.passwordResetUntil, sql`now()`)))
    .returning({ id: users.id });
  return rows.length > 0;
}
