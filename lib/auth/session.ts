import "server-only";
import { redirect } from "next/navigation";
import { getAuthFlags } from "@/db/queries/users";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string };

/**
 * Authoritative session check (Data Access Layer). getUser() asks Supabase
 * Auth, so sessions ended elsewhere (sign-out, password reset, takeover) are
 * rejected on the next page load (FR-025). Not cached on purpose.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/");
  return { id: data.user.id, email: data.user.email ?? "" };
}

/**
 * The verified user plus the session's access token, for queries that must
 * run under RLS (withRls). Used by every profile read and write (feature 002);
 * the user id always comes from here, never from the browser.
 */
export async function getUserSession(): Promise<{ user: CurrentUser; accessToken: string }> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) redirect("/");
  return { user, accessToken: data.session.access_token };
}

/**
 * True when the signed-in user arrived through a reset link in the last 15
 * minutes (users.password_reset_until). Being signed in alone is not enough to
 * set a password (FR-017).
 */
export async function hasOpenResetWindow(): Promise<boolean> {
  const supabase = await createClient();
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) return false;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return false;
  const flags = await getAuthFlags(data.session.access_token);
  return !!flags?.passwordResetUntil && flags.passwordResetUntil.getTime() > Date.now();
}
