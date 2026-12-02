import { isAuthApiError } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { isPublicPath } from "@/lib/auth/routing";
import { updateSession } from "@/lib/supabase/proxy";

// Route protection (Next.js 16 renamed middleware to proxy). Optimistic check
// from the session cookie; app/(app)/layout.tsx re-checks with Supabase.
export async function proxy(request: NextRequest) {
  const { supabase, response, claims } = await updateSession(request);
  const { pathname } = request.nextUrl;

  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    // Keep any refreshed session cookies.
    for (const cookie of response().cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (!isPublicPath(pathname)) {
    // FR-018: signed-out visitors only see the landing and reset pages.
    if (!claims) return redirectTo("/");
    // US4-3: the back button after sign-out must not show cached content.
    response().headers.set("Cache-Control", "private, no-store");
  } else if (pathname === "/" && claims) {
    // The cookie's JWT can outlive its user (deleted account, local db reset).
    // The signed-in layout then sends the visitor back here, so confirm with
    // Supabase before bouncing to the dashboard, or the two pages loop.
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) return redirectTo("/dashboard"); // FR-021
    // Supabase rejected the session: drop its cookies and show the landing page.
    if (isAuthApiError(error)) await supabase.auth.signOut({ scope: "local" });
  }

  return response();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|google-g.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
