# Mahoraga

Mahoraga tailors a resume to each job description and finds matching jobs. It is a Next.js 16 (App Router) app on Supabase, built spec-first: every feature has a spec, plan and task list in `specs/`.

**Current feature:** user authentication ([spec](specs/001-user-auth/spec.md), [plan](specs/001-user-auth/plan.md)): sign-in with Google or email and password, password reset, and route protection.

## Run locally

Prerequisites: Node 24, Docker Desktop.

```bash
npm install
npx supabase start   # local Postgres, Auth and a Mailpit inbox; applies supabase/migrations
cp .env.example .env.local   # then paste the values from `npx supabase status`
npm run dev          # http://localhost:3000
```

Reset emails are never really sent locally. Read them in the Mailpit inbox at http://127.0.0.1:54324.

The full validation guide, including the manual Google checks, is in [specs/001-user-auth/quickstart.md](specs/001-user-auth/quickstart.md).

## Environment variables

| Name | Where | Purpose |
|------|-------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon key; safe in the browser because row level security protects the data |
| `DATABASE_URL` | server only | Drizzle's Postgres connection (on Vercel: the transaction pooler URL, port 6543) |
| `SUPABASE_SERVICE_ROLE_KEY` | tests only | Lets the test suites create and clean up fake accounts. The app itself never uses it; don't set it on Vercel |
| `E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD` | tests only | The dedicated fake end-to-end account |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` | local Supabase only | Read by `supabase/config.toml` for Google sign-in |

## Tests

```bash
npm run typecheck && npm run lint
npm test            # Vitest: unit + integration (needs `npx supabase start`)
npm run test:e2e    # Playwright: builds the app, then runs the browser flows
```

GitHub Actions runs all of these on every pull request into `dev` (`.github/workflows/test.yml`).

## Database changes

Edit `db/schema.ts`, then:

```bash
npm run db:generate   # Drizzle writes a new migration into supabase/migrations
npm run db:reset      # the Supabase CLI applies it locally
```

Never run `drizzle-kit migrate`: the Supabase CLI is the only thing that applies migrations (`npx supabase db push` for the hosted project).

## Email in the testing phase

Supabase's built-in email only reaches the project's team members and allows very few emails per hour. That is enough while the team is testing. Before real users sign up, configure a free SMTP sender in Supabase; this needs a constitution amendment first (Principle II).

## Design system

UI code uses only the design tokens in `app/globals.css` and the shared components in `components/ui`. A unit test (`tests/unit/token-guard.test.ts`) fails on raw colors, arbitrary Tailwind values or inline styles.
