---

description: "Task list for User Authentication (001-user-auth)"
---

# Tasks: User Authentication

**Input**: Design documents from `/specs/001-user-auth/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (design-tokens.md, routes.md, auth-actions.md), quickstart.md

**Tests**: REQUIRED. The planning input asks for tests written before implementation for every acceptance criterion (Constitution IX). In every story phase, the test tasks come first and must be run and **seen failing** before starting that story's implementation tasks. Google sign-in is verified manually (T079).

**Organization**: Tasks are grouped by user story (spec.md priorities: US1–US3 = P1, US4–US5 = P2).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete tasks)
- **[Story]**: US1–US5 from spec.md
- Paths are relative to the repo root (single Next.js project, per plan.md)
- Before writing any Next.js code, read the relevant guide in `node_modules/next/dist/docs/` (AGENTS.md). Next 16 uses `proxy.ts` (not `middleware.ts`), and with `cacheComponents: true`, `cookies()` must be read inside `<Suspense>`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, tooling, local Supabase, CI skeleton

- [X] T001 Install runtime deps `@supabase/supabase-js @supabase/ssr drizzle-orm postgres zod lucide-react server-only` and dev deps `drizzle-kit vitest @vitejs/plugin-react vite-tsconfig-paths @playwright/test supabase dotenv` in package.json (each one justified in research.md §R6) — *Done with changes: `@types/node` bumped to ^24 (Vitest 5 requires ≥22; local Node is 24). `@vitejs/plugin-react` and `vite-tsconfig-paths` were not needed (unit tests run in Node and the `@` alias is set in vitest.config.ts).*
- [X] T002 Add npm scripts to package.json: `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:unit` (`vitest run tests/unit`), `test:int` (`vitest run tests/integration`), `test:e2e` (`playwright test`), `db:generate` (`drizzle-kit generate`), `db:reset` (`supabase db reset`, which applies every file in supabase/migrations to the local database). There is deliberately **no** `drizzle-kit migrate` script: Drizzle only writes migration files, and the Supabase CLI is the only thing that applies them (locally, in CI, and with `supabase db push` for the hosted project)
- [X] T003 [P] Create vitest.config.ts with two projects: `unit` (`tests/unit/**/*.test.ts`, environment node) and `integration` (`tests/integration/**/*.int.test.ts`, loads `.env.local` via dotenv, `fileParallelism: false`); use the tsconfig path alias `@/*`
- [X] T004 [P] Create playwright.config.ts: `testDir: tests/e2e`, `globalSetup: tests/e2e/global-setup.ts`, chromium only, `baseURL: http://localhost:3000`, `webServer` running `npm run build && npm run start` (reuse an existing server locally), `trace: 'retain-on-failure'`
- [X] T005 Run `npx supabase init` and edit supabase/config.toml: `[auth] site_url = "http://localhost:3000"`, `additional_redirect_urls = ["http://localhost:3000/auth/callback"]`; `[auth.email] enable_signup = true`, `enable_confirmations = false`, `otp_expiry = 3600`; `[auth.external.google] enabled = true`, `client_id = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)"`, `secret = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"`, `skip_nonce_check = false`
- [X] T006 [P] Create .env.example listing `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `E2E_TEST_EMAIL=e2e@example.test`, `E2E_TEST_PASSWORD`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` with fake placeholder values, and confirm .gitignore ignores `.env*.local`, `/test-results`, `/playwright-report`, `/supabase/.temp`, and `design/*.zip`
- [X] T007 [P] Create .github/workflows/test.yml per research.md §R10: `on: pull_request: branches: [dev]`. One `test` job on ubuntu-latest: checkout, `actions/setup-node` (Node 20, npm cache), `npm ci`, `supabase/setup-cli@v1`, `supabase start` with dummy `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID/SECRET`, export `supabase status -o env` values into `$GITHUB_ENV` mapped to the app variable names (plus fake `E2E_TEST_EMAIL/PASSWORD`; `supabase start` already applies supabase/migrations, so there is no separate migrate step), `npm run typecheck`, `npm run lint`, `npm test`, `npx playwright install --with-deps chromium`, `npm run test:e2e`, and upload `playwright-report/` as an artifact on failure

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Design system, data layer, env, Supabase clients, test harness. **No user story work starts until this phase is done.**

### Design system (build before any screen; contracts/design-tokens.md)

- [X] T008 Write tests/unit/token-guard.test.ts **first**: it scans `app/**/*.tsx` and `components/auth/**/*.tsx` and fails on any Tailwind arbitrary value (`-[` … `]`), any hex/`rgb(`/`hsl(` literal, or any `style={{` containing color, margin, padding, gap, font or size keys. In `components/ui/**`, it allows only the `var(--border-w)` arbitrary value. It also fails if `text-fg-3` appears anywhere (research.md §R2). It must pass on an empty tree and fail on a fixture string containing `p-[13px]`
- [X] T009 Replace app/globals.css with the exact `@theme` block from contracts/design-tokens.md §1 (namespace resets, colors, semantic aliases including `--color-page: #FFFFFF` and `--color-border-input: var(--color-brown-500)`, spacing `--spacing-1: 4px` … `--spacing-9: 96px`, radii, text sizes with line-height/weight/tracking, shadows, eases, `--animate-wheel-step`, `--animate-wheel-slow`). Add the `@keyframes wheel-step` (eight 45° steps over 0–100%), `:root { --border-w: 1.5px; --border-hair: 1px; }`, the `prefers-reduced-motion` rule from design/styles.css, and `body { @apply bg-page text-fg-1 font-sans text-body antialiased; }`. Delete the scaffold dark-mode block
- [X] T010 Update app/layout.tsx: load Instrument Sans (weights 400/500/600/700, `variable: '--font-instrument-sans'`) and IBM Plex Mono (400/500, `variable: '--font-plex-mono'`) with `next/font/google`, apply both variables on `<html>`, set metadata title "Mahoraga", and remove the Geist fonts
- [X] T011 [P] Copy the design favicon to app/icon.svg (delete app/favicon.ico) and add public/google-g.svg (official multicolor Google "G", 18×18 viewBox) — *Done with change: app/icon.svg was generated from the bold-cut geometry instead of copying the design favicon, which carries ~9 KB of embedded provenance metadata.*
- [X] T012 [P] Create components/ui/WheelMark.tsx porting design/screens.jsx (primitives) geometry exactly (knob positions `K`, standard vs bold cut when `size < 32`). Props `size`, `bold?`, `variant: 'color' | 'mono-dark' | 'on-dark'`. Outline/gold colors come from `var(--color-brown-800)`, `var(--color-gold-500)` and `var(--color-cream)` in SVG attributes. `aria-hidden`
- [X] T013 [P] Create components/ui/WheelLoader.tsx (`role="status"`, sr-only `label`, `animate-wheel-step`, uses WheelMark with `bold` when `size < 48`) and components/ui/Logo.tsx (WheelMark 26px + "Mahoraga" in `text-wordmark`, `gap-2`)
- [X] T014 [P] Create components/ui/Button.tsx matching `.mh-btn*` in design/styles.css:
  - Base: `inline-flex items-center justify-center gap-2 h-control px-btn-x rounded-md border-[length:var(--border-w)] border-outline text-button text-fg-1 bg-surface-1 transition focus-visible:outline-none focus-visible:shadow-focus`.
  - Variants: primary `bg-brand text-fg-on-gold shadow-ledge-sm hover:bg-brand-hover active:bg-brand-pressed`; secondary `shadow-ledge-sm hover:bg-surface-2`; ghost `border-transparent bg-transparent hover:bg-surface-2 active:bg-surface-3`; danger `text-danger-fg border-danger-fg hover:bg-danger-bg`. Primary and secondary also get `active:translate-y-press active:shadow-none`.
  - Sizes: sm `h-control-sm px-3 text-small rounded-btn-sm`; lg `h-control-lg px-5 text-body`.
  - `block` → `w-full`. `loading` → disabled + `aria-busy`. Disabled: `opacity-45 cursor-not-allowed shadow-none`. Icons 18px.
  - Uses the named size tokens from contracts/design-tokens.md §1.
- [X] T015 [P] Create components/ui/IconButton.tsx (required `label` → `aria-label` and `title`, default ghost, square `w-control` / `w-control-sm` / `w-control-lg` with `px-0`, lucide icon at 18px, stroke 1.75)
- [X] T016 [P] Create components/ui/TextField.tsx matching `.mh-field/.mh-label/.mh-input/.mh-error`:
  - Wrapper `flex flex-col gap-2` (8px, nearest token; the design uses 6px).
  - Label `text-label`, with a `labelAside` slot.
  - Input: `h-field px-field-x rounded-md border-[length:var(--border-w)] border-border-input bg-surface-1 text-body placeholder:text-fg-2 hover:border-outline focus:border-outline focus:shadow-focus focus:outline-none aria-invalid:border-danger-fg`.
  - Error text `text-small text-danger-fg`, linked by `aria-describedby`.
  - Forwards native input props.
- [X] T017 [P] Create components/ui/FormMessage.tsx (`tone: 'error' | 'info'`; error → `role="alert" text-small text-danger-fg`; info → `text-small text-fg-2`), components/ui/Divider.tsx (hairline rules `h-px bg-border-subtle`, centered `label` in `text-caption uppercase text-fg-2`, `gap-3`), and components/ui/Toast.tsx (`.mh-toast`: `inline-flex items-center gap-3 bg-surface-inverse text-fg-inverse rounded-toast shadow-toast px-4 py-2`, WheelMark 20px `variant="on-dark"`, optional dismiss button `text-gold-200`)
- [X] T018 Create components/auth/AuthLayout.tsx reproducing `LoginEdge` (design/screens.jsx (LoginVariants)) per contracts/design-tokens.md §4: `relative min-h-dvh bg-page overflow-hidden flex flex-col px-5 md:px-8 lg:px-9 py-6`; Logo top-left; decorative WheelMark at the right edge (`absolute size-watermark top-1/2 -translate-y-1/2 translate-x-1/2 right-0` or equivalent so it is cropped, `opacity-30`, `animate-wheel-slow`, `aria-hidden`, `pointer-events-none`); centered column `max-w-form flex flex-col gap-6` rendering props `eyebrow` (`text-mono text-fg-accent`), `title` (`text-h1`), `children`; footer `text-fine text-fg-2` "By continuing you agree to the Terms and Privacy Policy." Run T008 and confirm it passes

### Data layer (tests first)

- [X] T019 Create lib/env.ts: a Zod `publicEnv` schema (`NEXT_PUBLIC_SUPABASE_URL` url, `NEXT_PUBLIC_SUPABASE_ANON_KEY` min 1) and a `serverEnv()` schema in lib/env.server.ts that adds `DATABASE_URL` url and `SUPABASE_SERVICE_ROLE_KEY` min 1. lib/env.server.ts imports `server-only`. Both throw a readable error listing missing vars
- [X] T020 Create db/schema.ts with Drizzle per data-model.md, using `authUsers` and `authenticatedRole` from `drizzle-orm/supabase`. `users` table: `id: uuid().primaryKey().references(() => authUsers.id, { onDelete: 'cascade' })`, `profile_setup_complete: boolean().notNull().default(false)`, `first_signed_in_at: timestamp({ withTimezone: true })` (nullable), `password_set: boolean().notNull().default(false)`, `email_verified: boolean().notNull().default(false)`, `password_reset_until: timestamp({ withTimezone: true })` (nullable), `created_at: timestamp({ withTimezone: true }).notNull().defaultNow()`, policy `users_select_own` `for: 'select', to: authenticatedRole, using: sql\`id = (select auth.uid())\``, `.enableRLS()`. `auth_rate_limits` table: `key: text().primaryKey()`, `window_start: timestamp({ withTimezone: true }).notNull()`, `count: integer().notNull()`, `.enableRLS()` with **no policies**
- [X] T021 Create drizzle.config.ts (`dialect: 'postgresql'`, `schema: './db/schema.ts'`, `out: './supabase/migrations'`, `dbCredentials.url: process.env.DATABASE_URL`, `entities.roles.provider: 'supabase'`, `schemaFilter: ['public']`, `migrations: { prefix: 'supabase' }` so file names use the timestamp format the Supabase CLI expects), then run `npm run db:generate` to produce the first migration in supabase/migrations/
- [X] T022 Run `npx drizzle-kit generate --custom --name users_trigger` and write the SQL in the generated file: `create function public.handle_new_auth_user() returns trigger language plpgsql security definer set search_path = '' as $$ begin insert into public.users (id) values (new.id); return new; end $$;` plus `create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();` and `revoke all on function public.handle_new_auth_user() from public, anon, authenticated;`
- [X] T023 Create tests/helpers/supabase.ts: `adminClient()` (service role), `anonClient()`, `uniqueEmail(tag)` → `e2e+<tag>-<Date.now()>@example.test`, `createPasswordUser(email, password)` via `auth.admin.createUser({ email, password, email_confirm: true })`, and tests/helpers/mailpit.ts `latestEmailTo(address)` using the Mailpit HTTP API at `http://127.0.0.1:54324/api/v1` (search by recipient, return the HTML body and the first `/auth/confirm` link)
- [X] T024 Write tests/integration/rls.int.test.ts **first** (research.md §R9 verify): creating an auth user creates exactly one `public.users` row with `profile_setup_complete = false`, `password_set = false`, `email_verified = false`, `first_signed_in_at = null`, `password_reset_until = null`. `withRls` as user A selects A's row and gets **no** row for user B. `adminDb` sees both (proving the wrapper applies RLS). `anon` and `authenticated` clients get zero rows and no write access on `auth_rate_limits` and can't update `users` — *Written before T020–T022 (analysis item I3), seen failing, now passing (5/5).*
- [X] T025 Create db/client.ts (`import 'server-only'`): `adminDb = drizzle(postgres(serverEnv().DATABASE_URL, { prepare: false }), { schema })`, and `withRls(accessToken, fn)`. `withRls` verifies the token with `supabase.auth.getClaims(accessToken)` and then, in `adminDb.transaction`, runs `select set_config('request.jwt.claims', <claims json>, true)`, `select set_config('request.jwt.claim.sub', <sub>, true)` and `set local role authenticated`, calls `fn(tx)`, and resets the role in `finally`. Run `npm run db:reset` to apply the migrations and make T024 pass
- [X] T026 [P] Create lib/supabase/server.ts (`createServerClient` from `@supabase/ssr` with `cookies()` `getAll/setAll`, wrapped in try/catch for Server Component writes), lib/supabase/client.ts (`createBrowserClient`), and lib/supabase/admin.ts (`import 'server-only'`, service-role client with `auth: { persistSession: false, autoRefreshToken: false }`) — *Done with change: lib/supabase/client.ts was not kept; every auth call runs in Server Actions or route handlers, so no browser client is needed. Server pieces also include lib/auth/session.ts (`getCurrentUser`, the authoritative session check).*

### Shared auth logic (tests first)

- [X] T027 [P] Write tests/unit/schemas.test.ts **first**: `normalizeEmail('  Student@Example.com ')` → `student@example.com`. Email schema rejects `a@`, `@b.com`, `plain`. Password schema rejects 7 characters (`PASSWORD_TOO_SHORT`) and 73 characters (`PASSWORD_TOO_LONG`), and accepts 8 and 72 (FR-003, FR-004)
- [X] T028 [P] Write tests/unit/routing.test.ts **first** for `postSignInDestination(true) === '/setup'` and `postSignInDestination(false) === '/dashboard'` (FR-019/FR-020)
- [X] T029 Implement lib/auth/schemas.ts (`normalizeEmail`, `emailSchema` = trim + lowercase + email, `passwordSchema` = min 8 / max 72 with the error codes from contracts/auth-actions.md, `signUpSchema`, `signInSchema`, `resetRequestSchema`, `newPasswordSchema`) and lib/auth/routing.ts (`postSignInDestination`). Make T027 and T028 pass
- [X] T030 Create lib/auth/messages.ts mapping every `ErrorCode` in contracts/auth-actions.md to its exact user-facing copy (e.g. `INVALID_CREDENTIALS` → "Email or password is incorrect.", `EMAIL_IN_USE` → "An account already uses this email. Sign in, continue with Google, or reset your password.", `RATE_LIMITED` → "Too many attempts. Try again in 15 minutes or reset your password.") plus the notices `google_cancelled` → "Sign-in was cancelled.", `google_unavailable` → "Google sign-in is unavailable right now. Email sign-in still works.", `link_invalid` → "This reset link is no longer valid. Request a new one." Sentence case, no exclamation marks
- [X] T031 Create app/(app)/layout.tsx: a `<Suspense fallback={<WheelLoader size={40} label="Loading" />}>` around an async `SessionGate` that calls `createClient()` → `supabase.auth.getUser()` and `redirect('/')` on error or no user, then renders `children` inside `<main className="bg-page pt-6 pb-8 px-5 md:px-8 lg:px-9"><div className="max-w-content">`. Add placeholder pages app/(app)/setup/page.tsx (`h1` "Set up your profile", `text-h1`) and app/(app)/dashboard/page.tsx (`h1` "Dashboard"); their content is out of scope
- [X] T032 Create tests/e2e/global-setup.ts: idempotently ensure the dedicated account `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` exists via the admin API, with `public.users.password_set = true` and `first_signed_in_at` set (so it is a returning user), and create tests/e2e/fixtures.ts exporting `signInAsTestUser(page)` (fills the landing form and waits for `/dashboard`)

**Checkpoint**: tokens and components exist, the token guard passes, the RLS integration test passes, and placeholder signed-in pages render. User stories can start.

---

## Phase 3: User Story 1 - Sign up and sign in with email and password (Priority: P1) 🎯 MVP

**Goal**: A visitor creates an account and lands on profile setup. A returning user signs in and lands on the dashboard.

**Independent Test**: Sign up with a fresh email → `/setup`; sign out (clear cookies), sign in with the same credentials → `/dashboard`.

### Tests for User Story 1 (write first, confirm they FAIL) ⚠️

- [X] T033 [P] [US1] Write tests/e2e/signup.spec.ts: (US1-1) sign up with `uniqueEmail('signup')` and a valid password → URL `/setup`; (US1-2) sign up again with the same address → no navigation, the `EMAIL_IN_USE` message is visible; (US1-3) malformed email → the email field gets `aria-invalid="true"` and its message; 7-character password → the password field gets the `PASSWORD_TOO_SHORT` message; no account is created (verify via the admin API)
- [X] T034 [P] [US1] Write tests/e2e/signin.spec.ts: (US1-4) the dedicated test account signs in → `/dashboard`; (US1-5) wrong password **and** unknown email each show exactly "Email or password is incorrect." with the same DOM; the busy state shows the WheelLoader and "Signing you in…"
- [X] T035 [P] [US1] Write tests/integration/first-sign-in.int.test.ts: `claimFirstSignIn(id)` returns `true` on the first call and `false` on every later call; `markPasswordSet(id)` sets `password_set = true`
- [X] T036 [P] [US1] Write tests/integration/rate-limit.int.test.ts (FR-008): `hitRateLimit('signin:x@example.test', 5, 900)` returns true for calls 1–5 and false for call 6; after the window passes (set `window_start` back 16 minutes via `adminDb`), it returns true again with count 1. Write tests/e2e/signin-ratelimit.spec.ts: 6 wrong passwords for a `uniqueEmail('lock')` account → the `RATE_LIMITED` message, and a 7th attempt with the **correct** password is still refused

### Implementation for User Story 1

- [X] T037 [US1] Create db/queries/users.ts (`import 'server-only'`) with `claimFirstSignIn(userId)` (`update users set first_signed_in_at = now() where id = $1 and first_signed_in_at is null returning id` → boolean) and `markPasswordSet(userId)` (`password_set = true`), using `adminDb`. Make T035 pass
- [X] T038 [US1] Create lib/auth/rate-limit.ts with `hitRateLimit(key, max, windowSeconds)` as a single `adminDb` upsert into `auth_rate_limits` (reset `count = 1, window_start = now()` when `window_start < now() - window`, otherwise `count + 1`) returning `count <= max`, and `clearRateLimit(key)`. Make the integration part of T036 pass
- [X] T039 [US1] Create app/actions/auth.ts (`'use server'`) with the `ActionResult` and `ErrorCode` types from contracts/auth-actions.md, plus `signUp` and `signIn`:
  - `signUp`: parse with `signUpSchema` (field errors). Call `supabase.auth.signUp`, map "already registered" to `EMAIL_IN_USE` (FR-011a). Then `markPasswordSet`, then `claimFirstSignIn`, then `redirect(postSignInDestination(...))`.
  - `signIn`: parse. If `hitRateLimit('signin:'+email, 5, 900)` is false, return `RATE_LIMITED`. Call `signInWithPassword`. Any auth error → `INVALID_CREDENTIALS` (never reveal which part was wrong). On success, `clearRateLimit`, then `claimFirstSignIn`, then redirect.
  - *Implemented as in the contract instead (analysis item I2): every attempt counts and a successful sign-in clears the counter, which gives the same behavior.*
- [X] T040 [US1] Create components/auth/AuthForm.tsx (`'use client'`) reproducing `LoginForm` from design/screens.jsx (LoginVariants) in sign-in and sign-up modes, using `useActionState` with `signIn` / `signUp`:
  - Order: Google button (secondary, lg, block, `public/google-g.svg`, wired in US2; render it disabled with no handler until T050), `Divider` "or", Email `TextField` (`type="email"`, `autoComplete="email"`, placeholder "you@example.com"), Password `TextField` (`autoComplete` `current-password` / `new-password`, placeholder "At least 8 characters" in sign-up, `labelAside` = "Forgot password?" link to `/reset-password` in `text-label text-fg-accent`, sign-in only), `FormMessage` for errors, primary lg block submit ("Sign in" / "Create account").
  - Toggle line `text-small text-fg-2` ("New to Mahoraga? Create an account" / "Already have an account? Sign in").
  - While pending, replace the form with WheelLoader 64px + `text-mono text-fg-2` status ("Signing you in…" / "Creating your account…").
  - Field errors set `aria-invalid` on the right field.
- [X] T041 [US1] Implement app/page.tsx: `AuthLayout` with eyebrow "01 / sign in" or "01 / create account" and title "Welcome back." or "Start adapting." driven by `?mode=signup`, rendering `AuthForm`. Keep the static parts outside any Suspense boundary that reads cookies. Make T033, T034 and the e2e part of T036 pass, and keep T008 passing — *Done: the sign-in/create-account switch is an in-place toggle button, as in the design, rather than a `?mode=` URL. lib/supabase/server.ts calls `connection()` first so Supabase's background session load never runs during a prerender.*

**Checkpoint**: US1 works on its own: sign-up → `/setup`, sign-in → `/dashboard`, generic errors, lockout.

---

## Phase 4: User Story 2 - Sign in with Google (Priority: P1)

**Goal**: Google sign-in creates or reuses an account, routes first-time vs returning users, handles cancel, and takes over unverified password accounts with the same email (FR-011).

**Independent Test**: Manual checks G1–G5 in quickstart.md §5, plus the automated takeover tests below.

### Tests for User Story 2 (write first, confirm they FAIL) ⚠️

- [X] T042 [P] [US2] Write tests/unit/takeover.test.ts for `decideGoogleCallback`: `{passwordSet: true, emailVerified: false}` → `'takeover'`; `{true, true}` → `'link'`; `{false, false}` and `{false, true}` → `'none'`
- [X] T043 [P] [US2] Write tests/unit/callback-params.test.ts: the callback param schema accepts `{code}`, maps `{error: 'access_denied'}` to notice `google_cancelled`, and rejects an empty query (→ `google_unavailable`)
- [X] T044 [P] [US2] Write tests/integration/takeover.int.test.ts (research.md §R1 verify, SC-007):
  - (a) After `auth.signUp` with confirmations off, record whether `email_confirmed_at` is set (assert and log it, documenting the actual Supabase behavior).
  - (b) Seed a password user (`password_set = true`, `email_verified = false`) and sign them in from a second client to get session S2. Call `performTakeover(userId, currentSessionClient)`. Then `signInWithPassword` with the old password fails, `getUser(S2.access_token)` errors (or its refresh fails), and `password_set = false`.
  - (c) With `email_verified = true`, `decideGoogleCallback` → `'link'` and the password still works.

### Implementation for User Story 2

- [X] T045 [US2] Implement lib/auth/takeover.ts: `decideGoogleCallback` (pure) and `randomSecret()` (`crypto.getRandomValues`, 64 bytes, base64url). Make T042 pass
- [X] T046 [US2] Add `getAuthFlags(accessToken)` (via `withRls`, returns `password_set`, `email_verified`, `first_signed_in_at`) and `completeTakeover(userId)` (`adminDb`, `password_set = false`) to db/queries/users.ts
- [X] T047 [US2] Add `performTakeover(userId, supabase)` to lib/auth/takeover.ts: `adminClient().auth.admin.updateUserById(userId, { password: randomSecret() })`, then `supabase.auth.signOut({ scope: 'others' })`, then `completeTakeover(userId)`. Throw on any failure, so the callback can sign out and show `google_unavailable` rather than leave a half-done takeover. Make T044 pass — *Done with change (found by T044): an admin-API password change ends **every** session, including the new Google one, so `performTakeover` replaces the password with `supabase.auth.updateUser` on the Google session instead, then ends other sessions. It lives in lib/auth/takeover.server.ts. The app no longer uses `SUPABASE_SERVICE_ROLE_KEY` at all (only the test suites do), and lib/supabase/admin.ts was removed.*
- [X] T048 [US2] Create lib/auth/callback-params.ts (Zod: `{ code: string }` or `{ error: string, error_description?: string }`) and make T043 pass
- [X] T049 [US2] Implement app/auth/callback/route.ts (`GET`) per contracts/auth-actions.md:
  - Parse params: `error` → redirect `/?notice=google_cancelled`.
  - `exchangeCodeForSession(code)`: failure → `/?notice=google_unavailable`.
  - `getAuthFlags`, then `decideGoogleCallback`, then `performTakeover` on `'takeover'`.
  - `claimFirstSignIn`, then `NextResponse.redirect(postSignInDestination(...))`.
- [X] T050 [US2] Add `signInWithGoogle` to app/actions/auth.ts (`signInWithOAuth({ provider: 'google', options: { redirectTo: \`${origin}/auth/callback\` } })`, origin from request headers, `redirect(data.url)`, failure → `/?notice=google_unavailable`). Wire the AuthForm Google button to it with a busy state "Connecting to Google…"
- [X] T051 [US2] Show `?notice=` messages on app/page.tsx (inside a small Suspense-wrapped client component reading `searchParams`) using `Toast` and the copy from lib/auth/messages.ts (FR-007, Google-unavailable edge case)

**Checkpoint**: Automated takeover tests pass. The live Google flow is verified manually in T079.

---

## Phase 5: User Story 3 - Access control and landing pages (Priority: P1)

**Goal**: Signed-out visitors only see public pages. Signed-in users on `/` go to `/dashboard`.

**Independent Test**: Signed out, open `/dashboard`, `/setup` and `/anything` directly → each ends on `/` with no protected content.

### Tests for User Story 3 (write first, confirm they FAIL) ⚠️

- [X] T052 [P] [US3] Write tests/unit/public-paths.test.ts for `isPublicPath`: true for `/`, `/reset-password`, `/reset-password/new`, `/auth/callback`, `/auth/confirm`; false for `/dashboard`, `/setup`, `/settings`, `/reset-passwordx`, `/auth`
- [X] T053 [P] [US3] Write tests/e2e/redirects.spec.ts:
  - (US3-1) In a fresh context, `page.goto` each of `/dashboard`, `/setup` and `/does-not-exist` → final URL `/`, and the response body of the first request never contains "Dashboard" or "Set up your profile" (check via `page.on('response')`).
  - (US3-2) Signed in, `/setup` renders.
  - (US3-3) Signed in, `/` → `/dashboard`.
  - Deep-link edge case: signed out, open `/setup`, sign in as the returning test user → `/dashboard` (not `/setup`).

### Implementation for User Story 3

- [X] T054 [US3] Add `isPublicPath(pathname)` to lib/auth/routing.ts per contracts/routes.md (exact matches `/`, `/reset-password`, `/reset-password/new`; prefix `/auth/` only) and make T052 pass
- [X] T055 [US3] Create lib/supabase/proxy.ts with `updateSession(request)`: build `createServerClient` with request and response cookie `getAll/setAll` (the documented `@supabase/ssr` pattern), then call `supabase.auth.getClaims()`. Return `{ response, claims }`
- [X] T056 [US3] Create proxy.ts at the repo root (Next 16; read node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md first). It exports `proxy(request)`:
  - Call `updateSession`.
  - If `!isPublicPath` and no claims → `NextResponse.redirect(new URL('/', request.url))`, copying refreshed cookies.
  - If pathname is `/` and claims exist → redirect `/dashboard`.
  - Otherwise return the response, with `Cache-Control: private, no-store` on non-public paths (US4-3).
  - `config.matcher` excludes `_next/static`, `_next/image`, `icon.svg`, `google-g.svg` and image extensions.
- [X] T057 [US3] Make T053 pass. Confirm app/(app)/layout.tsx still redirects when the proxy is bypassed (unit-level: call `SessionGate` with no session, or e2e with a forged cookie → `/`) — *Done as an e2e test (analysis item U2): a forged auth cookie on /dashboard ends on / with no protected content.*

**Checkpoint**: All direct visits by signed-out users end on `/` (SC-003).

---

## Phase 6: User Story 4 - Stay signed in and sign out (Priority: P2)

**Goal**: Sessions survive browser restarts. Sign-out from any signed-in page ends the session everywhere it's checked.

**Independent Test**: Sign in, start a new browser context from the saved state → still signed in. Sign out from `/setup` → `/`, and protected pages are unreachable.

### Tests for User Story 4 (write first, confirm they FAIL) ⚠️

- [X] T058 [P] [US4] Write tests/e2e/session.spec.ts (US4-1, SC-005): sign in as the test user, save `context.storageState()`, close the context, open a new context with that state, then `/dashboard` renders without signing in. Assert the auth cookie's `expires` is ≥ 7 days ahead
- [X] T059 [P] [US4] Write tests/e2e/signout.spec.ts:
  - (US4-2) From `/setup`, click the "Sign out" IconButton (by accessible name) → `/`.
  - (US4-3) `page.goBack()` → ends on `/`, and no "Set up your profile" text is visible.
  - (US4-4) Two pages in one context, both on `/dashboard`. Sign out in page A, reload page B → `/`.
  - FR-023: the Sign out control is visible on both `/setup` and `/dashboard`.
- [X] T060 [P] [US4] Write tests/integration/revoked-session.int.test.ts (research.md §R4 verify): sign a user in on clients A and B, call `signOut({ scope: 'others' })` from A, then `getUser()` with B's still-unexpired access token returns an error. If it doesn't, the test fails with a message telling the implementer to set the JWT expiry to 300 s in supabase/config.toml `[auth] jwt_expiry` and note it in research.md

### Implementation for User Story 4

- [X] T061 [US4] Add `signOut` to app/actions/auth.ts (`supabase.auth.signOut({ scope: 'local' })`, then `redirect('/')`, FR-024)
- [X] T062 [US4] Create components/auth/TopNav.tsx reproducing design/screens.jsx (TopNav) without the nav items (they come with later features): `header` `h-header bg-surface-2 flex items-center gap-7 px-5 md:px-8 lg:px-9`, Logo, right side `ml-auto flex items-center gap-3` with the user's email (`text-small text-fg-2`) and a `<form action={signOut}>` containing `IconButton icon={LogOut} label="Sign out" size="sm"`
- [X] T063 [US4] Render TopNav in app/(app)/layout.tsx inside `SessionGate`, passing the email from `getUser()`, so every signed-in page has sign-out (FR-023). Make T058–T060 pass

**Checkpoint**: US4 passes; SC-005 covered.

---

## Phase 7: User Story 5 - Reset a forgotten password (Priority: P2)

**Goal**: Request a reset link, set a new password, get signed in, and end other sessions. The flow never reveals which emails exist and never creates passwords for Google-only accounts.

**Independent Test**: Request a reset for the test account, open the link from Mailpit, set a new password → signed in. The old password fails and the new one works.

### Tests for User Story 5 (write first, confirm they FAIL) ⚠️

- [X] T064 [P] [US5] Write tests/e2e/reset.spec.ts using tests/helpers/mailpit.ts:
  - (US5-1) Request a reset for `E2E_TEST_EMAIL` → an email arrives with a `/auth/confirm?token_hash=…&type=recovery` link.
  - (US5-2) Requesting for `uniqueEmail('nobody')` shows the identical confirmation text and sends no email.
  - (US5-3) Open the link, set a new password → lands on `/dashboard` (returning user). The old password now shows `INVALID_CREDENTIALS` and the new one works. Finally set the password back to `E2E_TEST_PASSWORD` via the admin API in `afterAll`.
  - (US5-4) Opening the same link a second time → `/reset-password?error=link_invalid` with the "no longer valid" message and the request form visible.
  - Expired link: a `token_hash` that is invalid by construction gives the same result.
- [X] T065 [P] [US5] Write tests/integration/reset.int.test.ts:
  - (US5-5, FR-017) `hasPasswordByEmail` is false for a user with `password_set = false`, so `requestReset` sends nothing (Mailpit count unchanged) and still returns `{ ok: true }`.
  - (FR-015) A 4th request for the same address within an hour sends no email but returns `{ ok: true }`.
  - After `/auth/confirm` succeeds, `email_verified = true` and `password_reset_until` is about 15 minutes in the future.
  - (FR-016) After `setNewPassword`, a second session of that user is rejected by `getUser()`, and `password_reset_until` is back to null (the window is single-use).
  - (FR-017, security) A user who is signed in normally (email/password or Google-only) but has **no** open reset window calls `setNewPassword` → `LINK_INVALID`, and their password is unchanged (old password still signs in; a Google-only user still has `password_set = false`).
  - A reset window older than 15 minutes (set `password_reset_until` in the past via `adminDb`) → `setNewPassword` returns `LINK_INVALID`.

### Implementation for User Story 5

- [X] T066 [US5] Add `hasPasswordByEmail(email)` (`adminDb`: `select u.password_set from public.users u join auth.users a on a.id = u.id where lower(a.email) = $1`, false when there's no row) plus two reset-window functions to db/queries/users.ts:
  - `startPasswordReset(userId)` (`adminDb`): `email_verified = true, password_reset_until = now() + interval '15 minutes'`. This replaces `markEmailVerified`.
  - `consumePasswordReset(userId)` (`adminDb`): `update users set password_reset_until = null where id = $1 and password_reset_until > now() returning id`. Returns true only if an open window existed, so it is atomic and single-use.
  - Also add `password_reset_until` to the fields returned by `getAuthFlags`.
- [X] T067 [US5] Create supabase/templates/recovery.html (subject "Reset your Mahoraga password"; body links to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`; plain, on-brand copy, no exclamation marks) and register it in supabase/config.toml under `[auth.email.template.recovery]` — *Created early, in Phase 1: `supabase start` refuses to run when the configured template file is missing.*
- [X] T068 [US5] Add `requestReset` to app/actions/auth.ts:
  - Parse the email (`INVALID_EMAIL` on malformed input).
  - If `hitRateLimit('reset:'+email, 3, 3600)` passes **and** `hasPasswordByEmail(email)` is true, call `resetPasswordForEmail(email)`. If sending fails, log it on the server (`console.error` with the error code only, never the email address) and still return `{ ok: true }`, so the reply never reveals whether an account exists (FR-014, spec edge case "Email sending unavailable").
  - Otherwise return `{ ok: true }` without sending.
- [X] T069 [US5] Implement app/auth/confirm/route.ts (`GET`):
  - Zod-parse `{ token_hash, type: 'recovery' }`. Invalid → `/reset-password?error=link_invalid`.
  - `verifyOtp({ token_hash, type: 'recovery' })`. Failure → same redirect.
  - On success, `startPasswordReset(user.id)`, then redirect `/reset-password/new`.
- [X] T070 [US5] Add `setNewPassword` to app/actions/auth.ts. Being signed in is **not** enough; the user must have just come through a reset link: — *Done with one refinement: the window is checked first and consumed only after the password is saved, so a rejected password (e.g. Supabase's `same_password`, now its own message) can be retried without a new link.*
  - Require a session (`getUser()`), otherwise `LINK_INVALID`.
  - Parse the password (field errors don't use up the reset window).
  - `consumePasswordReset(user.id)`. If false (no open window, expired, or already used) → `LINK_INVALID` and change nothing (FR-017).
  - Then `updateUser({ password })`, then `signOut({ scope: 'others' })`.
  - `markPasswordSet` (keeps the flag true), then `claimFirstSignIn`, then `redirect(postSignInDestination(...))`.
- [X] T071 [US5] Create app/reset-password/page.tsx using `AuthLayout` (eyebrow "02 / reset password", title "Reset your password.") with a client form: Email `TextField`, primary lg block "Send reset link". After every valid submit (sent, not sent, or send failed), show "If an account uses this email, a reset link is on its way. It can take a few minutes; you can request another if it does not arrive." On `?error=link_invalid`, show the `link_invalid` message above the form. Add a "Back to sign in" link (`text-fg-accent`)
- [X] T072 [US5] Create app/reset-password/new/page.tsx using `AuthLayout` (eyebrow "02 / new password", title "Choose a new password.") with a password `TextField` (`autoComplete="new-password"`, placeholder "At least 8 characters") and primary "Save password", wired to `setNewPassword`. A Suspense-wrapped check redirects to `/reset-password?error=link_invalid` when the visitor is signed out **or** has no open reset window (`getAuthFlags().password_reset_until` is null or in the past). A normally signed-in user can't use this page. Make T064 and T065 pass, and keep T008 passing

**Checkpoint**: All five stories pass their automated tests.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T073 [P] Run the full suite locally exactly as CI does (`npm run typecheck && npm run lint && npm test && npm run test:e2e`) and fix any flakiness (no fixed sleeps; wait on URLs and roles)
- [X] T074 [P] Accessibility pass on `/`, `/reset-password`, `/reset-password/new` and `/setup`: keyboard-only flow (tab order, visible focus ring `shadow-focus`), labels tied to inputs, `role="alert"` on errors, and the WheelLoader has a status label. Verify text pairs used against the ratios in research.md §R2 (no `fg-3` text, gold only on fills, ink on gold) — *Done: keyboard order follows the visual order (Google → Email → Forgot password → Password → Sign in → Create an account), every control shows a focus indicator, no horizontal scroll at 1280 or 390 px.*
- [X] T075 [P] Visual check per quickstart.md §6: compare `/` with design/index.html at 1280×800 and 390×844. The only differences allowed are those listed in research.md §R2 and contracts/design-tokens.md §4. Record any other mismatch and fix it with tokens (add a named token to app/globals.css **and** contracts/design-tokens.md, never an arbitrary value) — *Done: the comparison caught and fixed three bugs (unclosed google-g.svg, primary button losing its gold to the base background class, eyebrow missing `font-mono`). Remaining differences are only the documented ones (white page, AA border and text colors, nearest-token spacing such as 96 px vs ~102 px side padding and 24 px vs 20 px form gap). The decorative wheel is hidden below the md breakpoint so it never sits behind form text.*
- [X] T076 [P] Security review of the diff: `DATABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are imported only from `server-only` modules (`grep` that no client component imports db/ or lib/supabase/admin.ts or lib/env.server.ts); no `NEXT_PUBLIC_` on secrets; no real personal data in tests (only `@example.test`); RLS enabled on `users` and `auth_rate_limits` in the generated migration
- [X] T077 Update README.md with local setup (link to specs/001-user-auth/quickstart.md), the env var table from plan.md, and the testing-phase email note (built-in Supabase email reaches team members only; research.md §R7)
- [X] T078 Update specs/001-user-auth/research.md §R1 and §R4 with the observed results of T044(a) and T060 (Supabase's actual `email_confirmed_at` behavior; whether a JWT expiry change was needed)
- [ ] T079 Manual Google verification G1–G5 from quickstart.md §5 with a real Google test account against the local stack. Record the results in the pull request description (Constitution IX allows the manual exception per the planning input)
- [ ] T080 Open the PR into `dev` and confirm `.github/workflows/test.yml` runs green. Ask the repo admin to mark the `test` check as required in `dev` branch protection (research.md §R10)
- [ ] T081 Set up the hosted environment (needed before `dev` is merged into `main`). supabase/config.toml only affects the local stack, so make the hosted project match it, and record each step in README.md:
  - **Supabase dashboard → Authentication**:
    - Turn **off** "Confirm email" (FR-002; hosted projects have it on by default).
    - Email link/OTP expiry 3600 s (FR-013).
    - Site URL = the Vercel production URL; redirect URLs include `<prod-url>/auth/callback` and `<preview-pattern>/auth/callback`.
    - Paste the supabase/templates/recovery.html subject and body into the "Reset password" email template.
    - Enable the Google provider with the production OAuth client ID and secret.
  - **Google Cloud console**: add the hosted callback `https://<project-ref>.supabase.co/auth/v1/callback` to the OAuth client's authorized redirect URIs.
  - **Database**: `npx supabase link --project-ref <ref>` then `npx supabase db push` to apply supabase/migrations. Verify in the dashboard that RLS is enabled on `users` and `auth_rate_limits` and that the `on_auth_user_created` trigger exists.
  - **Vercel → Environment Variables**:
    - Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public).
    - Set `DATABASE_URL` (the transaction pooler URL, port 6543), server-only with no `NEXT_PUBLIC_` prefix. *Updated:* the app no longer needs `SUPABASE_SERVICE_ROLE_KEY`; don't set it on Vercel.
    - Set **Minimum password length** to 8 in Authentication settings (the local config already does).
    - Don't set the E2E variables there.
  - **Smoke test on the deployed URL**: email sign-up lands on `/setup` immediately, with no confirmation email.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → user stories → **Polish (Phase 8)**.
- Inside Phase 2: T008 → T009 → T010; T012–T017 in parallel after T009; T018 after T012–T017. Data layer T019 → T020 → T021 → T022 → T023 → T024 → T025. T026, T027 and T028 in parallel; T029 after T027–T028; T031 after T013 and T026; T032 after T025 and T026.

### User Story Dependencies

- **US1 (P1)**: after Phase 2. No dependency on other stories.
- **US2 (P1)**: after Phase 2. Shares app/actions/auth.ts and AuthForm.tsx with US1, so do US1 first (or coordinate edits to those two files).
- **US3 (P1)**: after Phase 2. Independent; its e2e "signed in" cases use `signInAsTestUser` (needs US1's form, T041).
- **US4 (P2)**: after Phase 2; sign-in for its tests needs US1 (T041).
- **US5 (P2)**: after Phase 2; the US5-3 sign-in check needs US1 (T041).

### Within Each User Story

- Test tasks first, run and **seen failing**, then implementation in listed order, then all of the story's tests green before moving on.

### Parallel Opportunities

- Phase 1: T003, T004, T006, T007.
- Phase 2: T011–T017 (separate component files); T026–T028.
- Every story's test tasks marked [P] (separate test files).
- After US1 is merged, US3, US4 and US5 can be split between the two team members (different files except app/actions/auth.ts; add actions in separate commits).

---

## Parallel Example: User Story 1

```bash
# Write all US1 tests together (all should fail):
Task: "T033 tests/e2e/signup.spec.ts"
Task: "T034 tests/e2e/signin.spec.ts"
Task: "T035 tests/integration/first-sign-in.int.test.ts"
Task: "T036 tests/integration/rate-limit.int.test.ts + tests/e2e/signin-ratelimit.spec.ts"
```

## Parallel Example: Foundational components

```bash
Task: "T012 components/ui/WheelMark.tsx"
Task: "T014 components/ui/Button.tsx"
Task: "T016 components/ui/TextField.tsx"
Task: "T017 components/ui/FormMessage.tsx, Divider.tsx, Toast.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup, then Phase 2 Foundational (design system and data layer).
2. Phase 3 (US1): tests first, then implementation.
3. **Stop and validate**: CI green, sign-up and sign-in work end to end.

### Incremental Delivery

1. Setup + Foundational → US1 (MVP) → US3 (access control; makes it safe to deploy) → US2 (Google) → US4 → US5.
2. One PR per story into `dev`, each reviewed by the other team member (Constitution VIII).

### Two-person split

After Phase 2 and US1: person A takes US2 + US4, person B takes US3 + US5.

---

## Notes

- [P] = different files, no dependency on incomplete tasks.
- Never use Tailwind arbitrary values or raw colors in screens. If a value is missing, add a named token to app/globals.css **and** contracts/design-tokens.md first.
- Commit after each task or logical group. Stop at any checkpoint to validate the story on its own.
