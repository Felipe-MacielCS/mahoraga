import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { completeTakeover } from "@/db/queries/users";
import { randomSecret } from "./takeover";

/**
 * Google takes over an account whose password was never verified: the
 * password is replaced with a secret nobody knows, every other session ends,
 * and the account is marked as having no password.
 *
 * `supabase` must hold the session the Google sign-in just created. The
 * password is changed through that session, not the admin API, because an
 * admin password change ends every session, including this one.
 * Throws on any failure so the caller can sign out instead of leaving a
 * half-finished takeover.
 */
export async function performTakeover(userId: string, supabase: SupabaseClient): Promise<void> {
  const { error: passwordError } = await supabase.auth.updateUser({ password: randomSecret() });
  if (passwordError) throw new Error(`takeover: password replace failed (${passwordError.code ?? passwordError.status})`);

  const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
  if (signOutError) throw new Error(`takeover: ending other sessions failed (${signOutError.code ?? signOutError.status})`);

  await completeTakeover(userId);
}
