export type PostSignInPath = "/setup" | "/dashboard";

// Every sign-in goes to profile setup until setup is complete, then to the
// dashboard (FR-019, FR-020 as changed by feature 002, FR-012b). /setup
// resumes the step the user reached. Deep links are deliberately not remembered.
export function postSignInDestination(setupComplete: boolean): PostSignInPath {
  return setupComplete ? "/dashboard" : "/setup";
}

const PUBLIC_PAGES = new Set(["/", "/reset-password", "/reset-password/new"]);

// Pages a signed-out visitor may open (contracts/routes.md, FR-018).
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PAGES.has(pathname) || pathname.startsWith("/auth/");
}
