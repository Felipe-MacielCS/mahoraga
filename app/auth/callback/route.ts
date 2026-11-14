import { type NextRequest, NextResponse } from "next/server";
import { claimFirstSignIn, getAuthFlags } from "@/db/queries/users";
import { parseCallbackParams } from "@/lib/auth/callback-params";
import { postSignInDestination } from "@/lib/auth/routing";
import { decideGoogleCallback } from "@/lib/auth/takeover";
import { performTakeover } from "@/lib/auth/takeover.server";
import { createClient } from "@/lib/supabase/server";

// Google returns here (via Supabase) after consent or cancel.
// contracts/auth-actions.md, "GET /auth/callback".
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const goTo = (path: string) => NextResponse.redirect(new URL(path, origin));

  const params = parseCallbackParams(request.nextUrl.searchParams);
  if (params.kind === "notice") return goTo(`/?notice=${params.notice}`);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(params.code);
  if (error || !data.session) return goTo("/?notice=google_unavailable");

  try {
    const flags = await getAuthFlags(data.session.access_token);
    const action = decideGoogleCallback({
      passwordSet: flags?.passwordSet ?? false,
      emailVerified: flags?.emailVerified ?? false,
    });
    if (action === "takeover") await performTakeover(data.user.id, supabase);

    await claimFirstSignIn(data.user.id);
    return goTo(postSignInDestination(flags?.profileSetupComplete ?? false));
  } catch (cause) {
    // Never leave someone signed in after a half-finished takeover.
    console.error("auth/callback failed", cause instanceof Error ? cause.message : cause);
    await supabase.auth.signOut({ scope: "local" });
    return goTo("/?notice=google_unavailable");
  }
}
