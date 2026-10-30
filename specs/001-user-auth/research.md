# Research: User Authentication

Phase 0 output for [plan.md](./plan.md). Items marked **Verify** are assumptions to confirm early in implementation, each with a test or check that proves them.

## R1. Auth provider and same-email behavior

- **Decision**: Supabase Auth with "Confirm email" **off** (FR-002), Google OAuth provider, PKCE flow via `@supabase/ssr`. FR-011 is implemented in the app: after the Google callback, if `accounts.password_set = true` and `accounts.email_verified = false`, the app takes over. It replaces the password with a random 64-byte secret through the admin API, ends every other session (`signOut({ scope: 'others' })`), and sets `password_set = false`.
- **Rationale**: Supabase keeps one user per email and automatically links a Google identity to an existing user with that email ([Identity Linking docs](https://supabase.com/docs/guides/auth/auth-identity-linking)). Linking can't be switched off, so "separate accounts" is impossible. The user chose **Google takes over**. With confirmation off, Supabase considers the email confirmed and keeps the password identity, so the app must disable it itself.
- **Alternatives considered**: Separate accounts (impossible: unique email). Turning on email confirmation (breaks FR-002). Blocking Google on a collision (user chose takeover).
- **Verified 2026-10-27** (tests/integration/takeover.int.test.ts): with confirmation off, `signUp` does set `email_confirmed_at`, so the app's own `users.email_verified` flag is required. An admin-API password change (`updateUserById`) ends **every** session of the user, including the new Google one, so the takeover changes the password with `updateUser` on the Google session and then calls `signOut({ scope: 'others' })`. The old password then fails, other sessions are rejected, and the Google session stays signed in. The app therefore no longer needs `SUPABASE_SERVICE_ROLE_KEY`. The random secret is 48 bytes (64 base64url characters), because Supabase rejects passwords over 72 characters.
- **Original verify note**: (a) With confirmation off, `signUp` sets `email_confirmed_at` and a later Google sign-in links to the same `auth.users.id`. (b) After takeover, `signInWithPassword` with the old password fails. Both are covered by an integration test against the local stack. If (a) is false (Supabase removes the email identity itself), the takeover step still runs and is harmless.

## R2. Design system → Tailwind tokens, and required deviations

- **Decision**: Source of truth is `design/styles.css`. The tokens are mapped one-to-one into Tailwind v4 `@theme` in `app/globals.css` (full table in [contracts/design-tokens.md](./contracts/design-tokens.md)). Default namespaces are reset (`--color-*: initial`, `--spacing-*`, etc.) so off-system utilities produce no CSS. Spacing utilities keep the design's names: `p-5` = `--space-5` = 24px.
- **Deviations from the design** (constitution wins over "follow exactly"):

  | Design | Problem | Plan |
  |--------|---------|------|
  | `LoginEdge` and app shell page background `--surface-2` (cream #FBF8F1) | Principle XI: white screens (user confirmed) | Page background `bg-page` (#FFFFFF). The cream surface is kept for the top nav, as in TopNav.jsx |
  | `--fg-3` #8F7E66 for the "or" divider, the footer note and placeholders | 3.93:1 on white, below AA 4.5:1 for 12–16px text | Text uses `fg-2` #6E5B45 (6.47:1). `fg-3` stays only for non-text decoration |
  | Input rest border `--border-input` #CFC3AD | 1.74:1, below the AA 3:1 required for control boundaries | Rest border uses `--brown-500` #8F7E66 (3.93:1). Hover darkens to `outline`, matching the focus state |

  All other values (gold #EBC05A with ink text at 10.05:1, `gold-700` links at 5.01:1, danger red at 5.69:1, 1.5px outline at 10.77:1) pass and are used unchanged.
- **Other adaptations**: The Google "G" is served from `public/` instead of being hot-linked from developers.google.com. The design's regex email check is replaced by the Zod schema (adds the 72-character password maximum, FR-003). Copy follows the design's voice rules: sentence case, no exclamation marks.

## R3. Fonts

- **Decision**: `next/font/google` for Instrument Sans (400/500/600/700) and IBM Plex Mono (400/500), exposed as CSS variables and wired into `--font-sans` and `--font-mono`.
- **Rationale**: Self-hosted at build time (no runtime Google Fonts request, no layout shift). It matches the families in `design/styles.css`, which itself suggests replacing the CSS `@import` with self-hosted files.
- **Alternatives**: The CSS `@import` from fonts.googleapis.com (render-blocking, third-party request at runtime).

## R4. Session checks with Next.js 16 (`proxy.ts`, Cache Components)

- **Naming**: the planning input asks for "Next.js middleware". In Next.js 16 `middleware.ts` is deprecated and renamed `proxy.ts`, with the same behavior (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/middleware.md`). The plan uses `proxy.ts`.
- **Decision**: `proxy.ts` refreshes Supabase cookies on every request and does optimistic redirects (signed out → `/`, signed in on `/` → `/dashboard`) from the JWT claims. The `(app)` layout calls `supabase.auth.getUser()` (a server round trip) inside `<Suspense>`, as `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md` requires for cookie reads. On error it redirects to `/`.
- **Rationale**: The Next docs say proxy is for optimistic checks, not full authorization. `getUser()` rejects sessions that a password reset or a takeover ended (FR-025) on the next page load.
- **Verified 2026-10-27** (tests/integration/revoked-session.int.test.ts): `getUser()` rejects an unexpired access token as soon as its session is revoked, so no JWT-expiry change was needed. Also found: the Supabase client starts a background session load that calls `Date.now()`, which Cache Components forbids during prerender, so `lib/supabase/server.ts` calls `connection()` first.
- **Original verify note**: `getUser()` returns an error for an access token whose session was revoked by `signOut({scope:'others'})` before the JWT expires. If it does not, lower the JWT expiry to 5 minutes in project settings (still free) and note it in the plan.

## R5. Rate limiting (FR-008, FR-015)

- **Decision**: A table `auth_rate_limits` plus a `hit_rate_limit(key, max, window)` SQL function executable only by `service_role`. Sign-in: 5 failures per normalized email per 15 minutes, after which attempts are blocked until the window ends. Reset: 3 emails per address per hour, plus Supabase's own 60-second per-address limit. Extra requests show the same generic confirmation.
- **Rationale**: Supabase's built-in limits are per IP, but the spec requires limits per account and per address.
- **Alternatives**: Upstash or Redis (new service, Principle X). In-memory counters (don't work on serverless).

## R6. New dependencies (Principle X)

| Dependency | Reason |
|------------|--------|
| `@supabase/supabase-js`, `@supabase/ssr` | Official clients; cookie sessions for App Router |
| `zod` | Constitution III, validation at every boundary |
| `drizzle-orm`, `drizzle-kit` (dev), `postgres` | Requested in the planning input: typed schema, RLS policies in code, migrations. `postgres` (postgres.js) is the driver Drizzle documents for Supabase |
| `lucide-react` | The design system's icon set (`log-out` in TopNav); tree-shaken |
| `vitest` (dev) | Fast unit tests for pure logic and the token guard |
| `@playwright/test` (dev) | End-to-end acceptance scenarios (Constitution IX) |
| `supabase` CLI (dev) | Local Postgres, Auth and Mailpit for repeatable tests; needs Docker (free) |

## R7. Email delivery

- **Decision (testing phase)**: Supabase's built-in email. Locally, reset emails land in the Supabase CLI's Mailpit inbox and are never really sent. On the hosted project, they reach only the team members' addresses, which is enough while the two of you are testing. Reset link template uses `{{ .TokenHash }}` → `/auth/confirm?token_hash=…&type=recovery`. Link expiry is 3600 s (FR-013), and links are single-use (Supabase built-in).
- **If sending fails**: the user still sees the same generic confirmation (decision 2026-10-26, FR-014). The failure is only logged on the server, without the email address.
- **Before real users sign up** (out of scope for this feature): add a free email sender (for example Brevo or Gmail SMTP) in Supabase's SMTP settings. This needs no code changes, but it needs a constitution amendment first, because Principle II lists the allowed services and an email sender isn't on it.

## R8. Testing strategy (test-first)

- **Order**: for each user story, the tests for its acceptance scenarios are committed **before** the implementation and are seen failing. tasks.md orders them that way. The traceability table in quickstart.md §4 maps every scenario to a test.
- **Unit (Vitest)**: email normalization and password bounds; `postSignInDestination`; `decideGoogleCallback`; `isPublicPath`; token guard (fails on arbitrary Tailwind values, hex or rgb literals, or inline style values in `app/` and `components/`).
- **Integration (Vitest, local Supabase)**: RLS (a user reads only their own `users` row; `auth_rate_limits` can't be read as `anon` or `authenticated`); the trigger creates the `users` row; `claimFirstSignIn` is true once then false; rate-limit windows; takeover (seed a password user via the admin API, link a Google-style identity by running the callback logic with a stubbed exchange, assert the old password fails and old sessions are rejected by `getUser()`).
- **End-to-end (Playwright)**: sign-up, sign-in, sign-out, password reset (reading the reset email from Mailpit's API) and redirects. They use a **dedicated test account** `e2e@example.test`, created idempotently in Playwright `globalSetup` through the admin API. Tests that need a brand-new account (sign-up, duplicate email, first-sign-in routing, rate limiting) use generated fake addresses (`e2e+<run-id>@example.test`), so the dedicated account is never locked out or changed. The password-reset test resets the dedicated account's password back to `E2E_TEST_PASSWORD` at the end.
- **Manual**: Google sign-in (first time, returning, cancel, takeover, link), per the planning input. See quickstart §5.

## R9. Drizzle with Supabase RLS

- **Decision**: Drizzle defines `public.users` and `public.auth_rate_limits` with `pgPolicy` and `.enableRLS()`, using the `drizzle-orm/supabase` helpers (`authenticatedRole`, `authUsers`, `authUid`). `drizzle-kit generate` writes SQL into `supabase/migrations`. A custom migration adds the `auth.users` insert trigger, which Drizzle can't model. At runtime, `withRls(accessToken, fn)` runs user-scoped queries in a transaction with `set local role authenticated` and the verified JWT claims (the pattern linked from the [Drizzle RLS docs](https://orm.drizzle.team/docs/rls)). `adminDb` is used only for the named service operations in data-model.md.
- **Rationale**: Supabase's `DATABASE_URL` connects as `postgres`, which bypasses RLS. Without the wrapper, RLS would exist but never apply to Drizzle reads.
- **Driver setting**: `postgres(DATABASE_URL, { prepare: false })`, because Supabase's transaction pooler (port 6543, needed on Vercel serverless) doesn't support prepared statements.
- **Alternatives**: supabase-js for all data access (rejected by the planning input). Raw SQL migrations by hand (lose typed schema).
- **Verify**: an integration test shows that a `withRls` query for user A returns no row for user B, and that a plain `adminDb` read does (proving the wrapper is what applies RLS).

## R10. CI (GitHub Actions)

- **Decision**: `.github/workflows/test.yml`, `on: pull_request: branches: [dev]`. One Ubuntu job: checkout, Node 20 with npm cache, `npm ci`, `supabase/setup-cli`, `supabase start` (Postgres, Auth, Mailpit in the runner's Docker; it also applies supabase/migrations, so there is no separate migrate step), `tsc --noEmit`, `npm run lint`, `vitest run`, `playwright install --with-deps chromium`, `next build`, `playwright test` (against `next start`). The Playwright report is uploaded as an artifact on failure.
- **Secrets**: none from GitHub. The local stack's URL, anon key, service-role key and `DATABASE_URL` are read from `supabase status -o env` inside the job. The Google provider gets dummy client values in CI, since Google isn't exercised there.
- **Rationale**: Quality Gate 2 (tests pass before merge). Free on GitHub Actions (public repos are unlimited; private repos have 2,000 minutes a month). A run is about 6–8 minutes.
- **Follow-up (repo setting, not code)**: mark the `test` check as required in `dev`'s branch protection.

