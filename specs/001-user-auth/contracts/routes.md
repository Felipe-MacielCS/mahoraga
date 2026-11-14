# Contract: Routes and Access Rules

| Path | Who can open it | Signed-out visitor | Signed-in user |
|------|-----------------|--------------------|----------------|
| `/` | everyone | landing (sign in / create account) | redirect → `/dashboard` (FR-021) |
| `/reset-password` | everyone | request-link form | shown (lets a signed-in user reset too) |
| `/reset-password/new` | signed in **with an open reset window** (`users.password_reset_until > now()`, set by `/auth/confirm`) | redirect → `/reset-password?error=link_invalid` | form if the window is open; otherwise redirect → `/reset-password?error=link_invalid` |
| `/auth/callback` | route handler | Google return (see auth-actions.md) | same |
| `/auth/confirm` | route handler | reset link verification | same |
| `/setup` | signed in | redirect → `/` (FR-018) | profile setup placeholder |
| `/dashboard` | signed in | redirect → `/` | dashboard placeholder |
| any other path | signed in | redirect → `/` | normal handling (404 if missing) |

**Public paths** (`lib/auth/routing.ts` `isPublicPath`): `/`, `/reset-password`, `/reset-password/new`, `/auth/*`, plus static assets (excluded by the `proxy.ts` matcher: `_next/static`, `_next/image`, `favicon.ico`, `google-g.svg`, image extensions).

**Rules**

1. `proxy.ts` (Next 16's name for middleware) refreshes the session cookie, then: if not public and there are no valid claims → `307` to `/` with no page content (FR-018). If `/` and there are claims → `307` to `/dashboard`.
2. The `(app)` layout re-checks with `getUser()` inside `<Suspense>`. On failure it calls `redirect('/')` (FR-025, revoked sessions).
3. Deep links are **not** remembered: after sign-in the destination is always `postSignInDestination()` (spec edge case).
4. Responses for `(app)` pages send `Cache-Control: private, no-store`, so the back button after sign-out does not show protected content from the browser cache (US4-3).
5. Query messages on `/`: `?notice=google_cancelled`, `?notice=google_unavailable`, `?notice=signed_out`, shown as a `Toast` or `FormMessage` with the spec's copy.
