# Implementation Plan: User Authentication

**Branch**: `001-user-auth` | **Date**: 2026-10-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-user-auth/spec.md`, plus planning input (stack, Drizzle, test-first, CI) given on 2026-10-26.

## Summary

Users sign in with Google or with an email and password (email confirmation disabled). Forgotten passwords are reset by email. When a Google sign-in uses the address of a never-verified password account, Google takes over that account. Signed-out visitors only reach the landing page and the reset pages. A first sign-in goes to profile setup and later sign-ins go to the dashboard. Sessions last until sign-out or a password reset.

Approach: Supabase Auth (free tier) with `@supabase/ssr` cookie sessions in a Next.js 16 App Router app. Routes are protected by Next.js middleware, which Next 16 renamed to **`proxy.ts`**. It refreshes the session and does the fast signed-in/signed-out redirect. Protected layouts re-check the user against Supabase behind `<Suspense>`. **Drizzle ORM** defines the app's tables (`public.users`, linked one-to-one to `auth.users`, and `public.auth_rate_limits`), their RLS policies, and the migrations. Queries made for a user run through an RLS-scoped transaction, so row-level security is enforced even though Drizzle connects with a privileged role. All writes go through Server Actions and route handlers, and every input is validated with Zod.

**Test-first**: for each user story, the Vitest and Playwright tests for its acceptance scenarios are written and seen failing before the implementation (Constitution IX). A GitHub Actions workflow runs type check, lint, Vitest and Playwright on every pull request into `dev`.

UI: the design system in `design/system/` is extracted into Tailwind v4 `@theme` tokens and shared components before any screen is built ([contracts/design-tokens.md](./contracts/design-tokens.md)). The landing page reproduces `LoginEdge`, and the signed-in shell reproduces `TopNav`, with the constitution-driven deviations in [research.md §R2](./research.md).

## Technical Context

**Language/Version**: TypeScript 5 (strict), React 19.3, Next.js 16.4.3 (App Router, `cacheComponents: true`, `proxy.ts`)

**Primary Dependencies**: `@supabase/supabase-js`, `@supabase/ssr`, `drizzle-orm` + `postgres` (driver), `zod`, `lucide-react`, Tailwind CSS v4 (installed), `next/font/google`

**Storage**: Supabase Postgres (free tier). Supabase manages `auth.*`. Drizzle-managed `public.users` and `public.auth_rate_limits`, with RLS enabled on both

**Testing**: Vitest (unit + integration against local Supabase); Playwright (end-to-end: sign-up, sign-in, sign-out, password reset, redirects, using a dedicated email/password test account); Google sign-in is tested manually; GitHub Actions on PRs into `dev`

**Target Platform**: Web on Vercel (free tier); evergreen desktop and mobile browsers

**Project Type**: Web application (single Next.js project)

**Performance Goals**: Sign-in to dashboard < 15 s (SC-002); static shell paints immediately, session UI streams behind Suspense

**Constraints**: Zero cost; no secrets in the browser; WCAG AA; only design tokens in UI code; reset emails reach only the team while on Supabase's built-in email (testing phase)

**Environment variables**:

| Name | Exposure | Why |
|------|----------|-----|
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase clients (as requested) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase clients (as requested). Safe in the browser because RLS protects the data |
| `DATABASE_URL` | **server only** | Required by Drizzle at runtime (migrations are applied by the Supabase CLI, not Drizzle). Not in the requested list, but Drizzle can't connect without it |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Admin API for the Google takeover (replace the password) and the CI and e2e setup that creates the test account. Not in the requested list (see Complexity Tracking) |
| `E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD` | test only | Dedicated fake test account (`e2e@example.test`) |

**Scale/Scope**: College project, under 1,000 users; 5 screens plus 1 signed-in shell

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (see bottom).*

| # | Principle | Status | How this plan complies |
|---|-----------|--------|------------------------|
| I | Truthful Output | N/A | No generated resume content. |
| II | Zero Cost | ✅ | Supabase, Vercel, GitHub Actions, Google OAuth (free, no billing). Built-in Supabase email while testing (§R7). The CI Supabase stack runs in the runner's Docker at no cost. |
| III | Type Safety | ✅ | Strict TS. Drizzle gives typed tables. Zod parses form input, env vars, callback and confirm params. |
| IV | Provider Independence | N/A | No AI calls. |
| V | Security & Privacy | ✅ | RLS on **every** table (`public.users`, `public.auth_rate_limits`), declared in the Drizzle schema. User-scoped queries run through `withRls()`, which switches to the `authenticated` role with the caller's verified JWT claims. The privileged `adminDb` is server-only and used only for the named service operations. `DATABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` have no public prefix and are imported only from `server-only` modules. Test data is fake. |
| VI | Responsible Scraping | N/A | — |
| VII | Spec First | ✅ | spec.md updated before this plan. tasks.md next. |
| VIII | Branching | ✅ | `001-user-auth` from `dev`. The CI workflow runs on PRs into `dev`. |
| IX | Automated Testing | ✅ | Tests written before implementation for every acceptance scenario (traceability table in quickstart.md). Exception allowed by the planning input: live Google consent is manual. Its logic (`decideGoogleCallback`, callback handler) is still unit-tested. |
| X | Simplicity | ✅ (justified) | Drizzle is a stated user requirement. Other additions are justified in §R6. |
| XI | Design Consistency | ✅ | White pages, gold rules, wheel logo and loader, tokens only, AA fixes (§R2). |

**Gate result: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/001-user-auth/
├── plan.md  research.md  data-model.md  quickstart.md
├── contracts/
│   ├── design-tokens.md   # Tailwind tokens + shared components (build first)
│   ├── routes.md          # pages, access rules, redirects
│   └── auth-actions.md    # Server Actions and route handlers
└── tasks.md               # /speckit-tasks
```

### Source Code (repository root)

```text
app/
├── globals.css                  # Tailwind @import + @theme design tokens
├── layout.tsx                   # next/font, white body
├── page.tsx                     # Landing: sign in / create account (LoginEdge)
├── reset-password/page.tsx      # request reset link
├── reset-password/new/page.tsx  # set new password
├── auth/callback/route.ts       # Google return: exchange, takeover, first-sign-in routing
├── auth/confirm/route.ts        # reset link verification
├── (app)/layout.tsx             # signed-in shell (TopNav + sign out), getUser() in Suspense
├── (app)/setup/page.tsx         # profile setup placeholder
├── (app)/dashboard/page.tsx     # dashboard placeholder
└── actions/auth.ts              # signUp, signIn, signInWithGoogle, signOut, requestReset, setNewPassword

components/ui/                   # Button, IconButton, TextField, FormMessage, Divider, WheelMark, WheelLoader, Logo, Toast
components/auth/                 # AuthLayout (LoginEdge frame), AuthForm, TopNav

db/
├── schema.ts                    # Drizzle tables + pgPolicy RLS (users, auth_rate_limits)
├── client.ts                    # server-only: adminDb (privileged) + withRls(accessToken, fn)
└── queries/users.ts             # claimFirstSignIn, getAuthFlags, markPasswordSet, startPasswordReset, consumePasswordReset, completeTakeover
drizzle.config.ts                # out: supabase/migrations

lib/
├── env.ts                       # Zod-parsed env (public / server split)
├── supabase/{server,client,admin,proxy}.ts
└── auth/{schemas,routing,takeover,rate-limit}.ts

proxy.ts                         # route protection ("middleware" in Next ≤15)
public/google-g.svg

supabase/
├── config.toml                  # local stack: confirmations off, otp_expiry 3600, Google provider via env()
├── migrations/                  # generated by drizzle-kit + one custom migration (auth.users trigger)
└── seed.sql                     # empty; test account is created by the e2e global setup through the admin API

tests/
├── unit/                        # schemas, routing, takeover decision, token guard
├── integration/                 # Vitest against local Supabase: RLS, users row lifecycle, takeover, rate limits
└── e2e/                         # Playwright: global-setup (test account), US1, US3, US4, US5, redirects
playwright.config.ts  vitest.config.ts

.github/workflows/test.yml       # PRs into dev: typecheck, lint, vitest, playwright
```

**Structure Decision**: Single Next.js project at the repo root. Drizzle owns the app schema and its migrations, and writes them into `supabase/migrations` so `supabase start` / `db reset` and production use one migration history.

## Build order

1. **Tooling and CI skeleton**: Vitest, Playwright, the local Supabase config, and the `test.yml` workflow (it fails at first, by design).
2. **Design system**: `@theme` tokens, then `components/ui`, plus the token-guard test.
3. **Data layer**: Drizzle schema and migrations, `withRls`, and integration tests for RLS. Tests come first.
4. **Per user story, in priority order (US1 → US2 → US3 → US4 → US5)**: write the failing tests (unit, integration, e2e), then implement until they pass.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Two data-access paths (supabase-js for auth, Drizzle for app tables) | Drizzle was requested for typed schema and migrations. Supabase Auth must still go through supabase-js and `@supabase/ssr` | Drizzle only: can't do OAuth, sessions or password reset. supabase-js only: rejected by the planning input |
| `withRls()` wrapper around Drizzle | Drizzle connects with the privileged `postgres` role, which bypasses RLS, so Principle V would be enforced only by app code | Plain Drizzle queries: RLS silently not applied to user-scoped reads |
| Server-only env vars beyond the two requested (`DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) | Drizzle needs a connection string. The takeover (FR-011) needs the admin API to replace a password, and the e2e setup needs it to create the test account | Writing `auth.users` directly with SQL: depends on Supabase's internal schema, which can change without notice |
| `users.password_set` / `email_verified` flags | With confirmation disabled, Supabase marks every sign-up confirmed, so it can't signal "inbox not proven" (FR-011) | `auth.users.email_confirmed_at`: always set, so a takeover would never trigger |

## Post-Design Constitution Re-check

After data-model.md and the contracts: RLS policies exist for both tables (`users`: select own row only; `auth_rate_limits`: no policies, so default deny). Drizzle generates the policies, so the migration can't omit them. Privileged writes are limited to the named functions in `db/queries/users.ts`. CI enforces Quality Gate 2. **PASS**.
