# Mahoraga

Mahoraga tailors a resume to each job description and finds matching jobs. It is a Next.js 16 (App Router) app on Supabase, built spec-first: every feature has a spec, plan and task list in `specs/`.

**Features:**

- User authentication ([spec](specs/001-user-auth/spec.md)): sign-in with Google or email and password, password reset, and route protection.
- User profile ([spec](specs/002-user-profile/spec.md)): contact details, experience, education, projects, skills and transcript.
- Resume tailoring ([spec](specs/003-resume-tailoring/spec.md), [plan](specs/003-resume-tailoring/plan.md)): paste a job description, get a one-page ATS-friendly resume built only from the profile, a report of what the job asks for that the profile doesn't show, saved resumes per job, and PDF download.
- Job matching ([spec](specs/004-job-matching/spec.md), [plan](specs/004-job-matching/plan.md)): find public job postings that match the profile and preferences, read why each one fits, and tailor a resume to any of them in one click.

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
| `AI_PROVIDER` | server only | `groq` for real resume generations, `fake` for scripted answers (every test suite uses `fake`) |
| `AI_MODEL` | server only | The Groq model, for example `openai/gpt-oss-120b` |
| `AI_API_KEY` | server only | The Groq API key; only needed with `AI_PROVIDER=groq`. Never give it a `NEXT_PUBLIC_` prefix |
| `JOB_SOURCES` | server only | `live` fetches the public job feeds; `fake` serves saved fixtures (every test suite uses `fake`). Defaults to `live` |
| `JOBS_AI_MODEL` | server only | The model for the job review, default `openai/gpt-oss-20b`: same provider and key as `AI_MODEL`, its own free per-model quota |

## Resume tailoring and the AI provider

Resumes are generated through one shared AI interface in `lib/ai/` (Constitution IV). The model only chooses profile items and rewords accomplishments; code checks every bullet against the profile before anything is shown (Constitution I).

- Use **Groq's free tier**. In the Groq console, turn on **Zero Data Retention** (Data Controls) and check the chosen model's request and token limits; one generation sends about 6,000 to 10,000 tokens ([research §R1](specs/003-resume-tailoring/research.md)).
- **Don't use the Gemini free tier for profile data.** Its terms say Google may use what you send and not to submit personal information.
- Try it only with fake profiles. `npm run eval:tailor` runs the fake fixtures through the real provider and prints how many bullets the checks kept and rejected; run it when the prompt in `lib/resume/prompt.ts` changes. It never runs in CI.

## Job matching and job sources

Searches read four free public job feeds ([research §R1](specs/004-job-matching/research.md)): **Greenhouse** and **Lever** company boards (the team-kept list in `lib/jobs/companies.ts`), and the **Remote OK** and **Arbeitnow** remote feeds. Every request goes through one helper, `lib/jobs/fetch.server.ts` (Constitution VI): it identifies Mahoraga in its User-Agent, obeys `robots.txt` (cached 24 hours), waits at least 1 second (or the `Crawl-delay`) between requests to a host, and gives up after 10 seconds or 5 MB. Postings go into a shared cache refreshed at most every 12 hours, so a source is fetched about twice a day however many people search.

Code finds candidates from the profile's skills, roles and field of study; the AI then keeps or rejects each one in rounds of 10, and code checks every profile item it cites (Constitution I). Users get 5 searches a day; when the AI quota runs out, results are ranked by code and marked "Not reviewed by the AI".

- Links to a posting keep the referrer and follow, and name the source, as Remote OK's terms ask. Don't use the Remote OK logo.
- To add a company, check that its board token returns postings and that its full feed is under 5 MB, then add it to `lib/jobs/companies.ts`.
- `npm run check:job-sources` fetches every live source once through the real helper and prints posting and drop counts per board. Run it before a demo and when an adapter changes. It writes nothing to the database and never runs in CI.
- `npm run eval:jobs` runs fake profiles against the saved postings through the real provider (`AI_PROVIDER=groq`) and prints kept and rejected counts; run it when `lib/jobs/review-prompt.ts` changes. Never in CI.

## Tests

```bash
npm run typecheck && npm run lint
npm test            # Vitest: unit + integration (needs `npx supabase start`)
npm run test:e2e    # Playwright: builds the app, then runs the browser flows (stop `npm run dev` first; port 3000 must be free)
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
