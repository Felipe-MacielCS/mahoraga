# Quickstart: Validate User Authentication

## 1. Prerequisites

- Node 20+, Docker Desktop (local Supabase stack), Supabase CLI (`npx supabase`).
- A Google Cloud OAuth client (free, no billing account) for the manual Google checks only. Redirect URI `http://127.0.0.1:54321/auth/v1/callback`.
- `.env.local` (never committed; values from `npx supabase status`). Variables are described in [plan.md, Environment variables](./plan.md#technical-context):

  ```text
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
  NEXT_PUBLIC_SUPABASE_ANON_KEY=...
  DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
  SUPABASE_SERVICE_ROLE_KEY=...   # tests only; the app doesn't use it
  E2E_TEST_EMAIL=e2e@example.test
  E2E_TEST_PASSWORD=<any fake 8–72 char password>
  SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...   # read by supabase/config.toml via env()
  SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
  ```

## 2. Run locally

```bash
npm install
npx supabase start         # Postgres, Auth, Mailpit inbox at http://127.0.0.1:54324; also applies supabase/migrations
npm run dev
```

After changing db/schema.ts: `npm run db:generate` (Drizzle writes a new migration file), then `npm run db:reset` (the Supabase CLI applies it). Never run `drizzle-kit migrate`: the Supabase CLI is the only thing that applies migrations, locally, in CI, and with `npx supabase db push` for the hosted project (tasks.md T081).

## 3. Automated checks (same as CI)

```bash
npx tsc --noEmit && npm run lint
npx vitest run             # unit + integration (needs the local stack running)
npx playwright test        # creates the e2e test account in globalSetup, then runs the flows
```

Expected: all green. On a pull request into `dev`, `.github/workflows/test.yml` runs these same steps against a fresh Supabase stack in the runner ([research.md §R10](./research.md)).

## 4. Acceptance traceability (tests are written before the code)

| Scenario | Test |
|----------|------|
| US1-1 sign up → setup | e2e `signup.spec.ts` |
| US1-2 duplicate email | e2e `signup.spec.ts` |
| US1-3 invalid email or password | unit `schemas.test.ts` + e2e `signup.spec.ts` |
| US1-4 returning sign-in → dashboard | e2e `signin.spec.ts` (dedicated account) |
| US1-5 generic error | e2e `signin.spec.ts` |
| US2-1…5 Google | unit `takeover.test.ts`, integration `takeover.int.test.ts`; live flow **manual** (§5) |
| US3-1…3 redirects | e2e `redirects.spec.ts`; unit `routing.test.ts` |
| US4-1 persists across browser restart | e2e `session.spec.ts` (new context from saved storage state) |
| US4-2…4 sign-out, back button, two tabs | e2e `signout.spec.ts` |
| US5-1…5 reset | e2e `reset.spec.ts` (Mailpit API); integration for Google-only (US5-5) |
| FR-008 / FR-015 rate limits | integration `rate-limit.int.test.ts` + e2e (generated addresses) |
| RLS on every table | integration `rls.int.test.ts` |
| Tokens only in UI | unit `token-guard.test.ts` |

## 5. Manual Google checks

| # | Steps | Expected |
|---|-------|----------|
| G1 | New Google test account → "Continue with Google" | `/setup` (US2-1) |
| G2 | Sign out, Google again | `/dashboard` (US2-2) |
| G3 | Start Google, cancel on Google's screen | `/` with "Sign-in was cancelled" (US2-3) |
| G4 | Sign up with email+password using the Google test address (no reset). Sign in with it in a second browser. Then in browser 1, "Continue with Google" | browser 1 signed in. Old password rejected. Browser 2 sent to `/` on its next page load (US2-4, SC-007) |
| G5 | As G4, but complete a password reset first | same account. Password still works (US2-5) |

## 6. Visual check against the design

Serve `design/` (`npx serve design`) and open `index.html` (it shows the login while signed out) next to `http://localhost:3000` at 1280×800. The only intended differences are listed in [research.md §R2](./research.md) and [contracts/design-tokens.md §4](./contracts/design-tokens.md).
