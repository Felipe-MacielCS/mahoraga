export type PostSignInPath = "/setup" | "/dashboard";

// First-ever sign-in goes to profile setup, every later one to the dashboard
// (FR-019, FR-020). Deep links are deliberately not remembered.
export function postSignInDestination(firstSignIn: boolean): PostSignInPath {
  return firstSignIn ? "/setup" : "/dashboard";
}

const PUBLIC_PAGES = new Set(["/", "/reset-password", "/reset-password/new"]);

// Pages a signed-out visitor may open (contracts/routes.md, FR-018).
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PAGES.has(pathname) || pathname.startsWith("/auth/");
}
