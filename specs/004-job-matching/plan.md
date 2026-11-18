# Implementation Plan: Job Matching

**Branch**: `004-job-matching` | **Date**: 2026-11-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-job-matching/spec.md` (with 3 clarifications from 2026-11-14).

## Summary

A signed-in user with a finished profile opens "Matching jobs", sets where and what kind of job they want, and asks Mahoraga to find jobs. The code gathers public postings from four job sources, keeps the ones related to the profile, and the AI judges each candidate, keeping or rejecting it; rejections make the code bring more candidates, for up to three rounds. The user sees the kept jobs ranked by match, can read any job's full description with an explanation of the fit, and can tailor a resume to it in one click through feature 003.

Approach: four source adapters (Greenhouse and Lever company boards from a team-kept company list, and the Remote OK and Arbeitnow remote feeds) behind one polite fetch helper that obeys `robots.txt`, waits between requests per host and identifies Mahoraga. Postings go into a shared cache refreshed at most every 12 hours, and are normalized to plain text. Pure code scores candidates against the profile and preferences; the AI reviews them in batches of 10 through the shared AI interface on a separate model with its own free quota, and code checks every profile item the AI cites. Searches and found jobs are written only by the server, as with 003's generation records. "Tailor resume" calls 003's pipeline with the job's description and a snapshot of the job.

## Technical Context

**Language/Version**: TypeScript 5 (strict), React 19.3, Next.js 16.4.3 (App Router, `cacheComponents`, `proxy.ts`)

**Primary Dependencies**: existing (`@supabase/ssr`, `drizzle-orm`, `postgres`, `zod` 4, `lucide-react`, Tailwind v4, 003's `lib/ai` and `lib/resume`) plus **`robots-parser@3.0.1`** ([research.md §R2](./research.md))

**AI**: the shared interface from 003 (`lib/ai`), Groq free tier; the review uses `JOBS_AI_MODEL` (default `openai/gpt-oss-20b`), a separate per-model quota from tailoring (research §R6)

**Storage**: Supabase Postgres (free tier): new `job_preferences`, `job_searches`, `found_jobs`, `job_postings`, `job_source_state`; `tailored_resumes` gains four nullable source-job columns ([data-model.md](./data-model.md))

**External services**: Greenhouse Job Board API, Lever Postings API, Remote OK API, Arbeitnow Job Board API. All free, public, no keys (research §R1)

**Testing**: Vitest unit and integration (local Supabase), Playwright e2e, GitHub Actions on PRs into `dev`, all with `JOB_SOURCES=fake` and `AI_PROVIDER=fake`; manual `check:job-sources` and `eval:jobs` scripts against the live sources and provider

**Target Platform**: Web on Vercel (free tier); evergreen desktop and mobile browsers

**Project Type**: Web application (single Next.js project)

**Performance Goals**: 90% of searches show results within 60 s (SC-001): source refresh ≤ 25 s (usually skipped, cache), up to 3 review rounds of ≤ 20 s each within a 60 s budget, `maxDuration = 60`

**Constraints**: zero cost; robots rules, 1 s minimum per host, honest User-Agent; no personal identifiers to sources or the AI; users can't write searches or found jobs; 5 searches per user per day; at most 20 kept jobs per search (spec allows 50); review requests about 4,000 tokens to stay under 8,000 tokens per minute; design tokens only; WCAG AA

**Environment variables**: `JOB_SOURCES` (`live` | `fake`), `JOBS_AI_MODEL`; server-only in `lib/env.server.ts`

**Scale/Scope**: under 1,000 users; 4 sources, 15–20 company boards; 2 new pages, 3 Server Actions, 5 tables

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (see bottom).*

| # | Principle | Status | How this plan complies |
|---|-----------|--------|------------------------|
| I | Truthful Output | ✅ | "Why it fits" shows only profile items, by the profile's own names, for refs code has checked; a "keep" with no valid profile ref is rejected (§R6). Tailoring goes through 003's verified pipeline unchanged. Posting facts (title, company, location) come from the source, never the AI. |
| II | Zero Cost | ✅ | Free public job feeds, no keys; Groq free tier on a separate model; daily search limit, result limit, 3 review rounds max; quota errors degrade to code-ranked results (FR-014d), never a paid fallback. |
| III | Type Safety | ✅ | Every source response, the AI review answer, action inputs and env vars are parsed with Zod; failures are dropped and counted, never passed on (§R4). |
| IV | Provider Independence | ✅ | The review uses `getAiClient()` with a model override from env; no provider code outside `lib/ai` (existing lint rule and boundary test). |
| V | Security & Privacy | ✅ | Sources receive only feed URLs (no user data at all; filtering happens locally). The AI receives skills, role titles, project names, field of study and preferences; no contact details, accomplishment text or ids (unit-tested). RLS on all 5 new tables; server-only writes for searches, found jobs and the cache. Fixtures are fake. |
| VI | Responsible Scraping | ✅ | Only sources whose terms allow it (Remotive dropped for its robots rule, LinkedIn and Indeed out); robots checked and cached 24 h per RFC 9309; ≥ 1 s per host and crawl-delay obeyed; honest User-Agent; each adapter tested against saved responses; live checks only by hand (§R1, §R2, §R9). |
| VII | Spec First | ✅ | Spec clarified (3 answers). 003's spec and data model get the source-job addition before the code. |
| VIII | Branching | ✅ | `004-job-matching` from `dev` at `b81cc39`; PR into `dev`, reviewed by the other team member. |
| IX | Automated Testing | ✅ | Every acceptance scenario has a test (quickstart §3), written first. |
| X | Simplicity | ✅ (justified) | One small dependency (`robots-parser`). JSON feeds instead of HTML scraping. Lazy cache refresh instead of a scheduler. Extra structure under Complexity Tracking. |
| XI | Design Consistency | ✅ | White pages, existing tokens and components; the design's MatchesScreen layout; the wheel as the loading indicator; `MatchScore` meter with the level in words (not color alone). |

**Gate result: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/004-job-matching/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── checklists/requirements.md
├── contracts/
│   ├── routes.md          # pages and navigation
│   ├── job-actions.md     # Server Actions, queries, error codes
│   ├── job-sources.md     # source adapter interface, per-source mapping, fixtures
│   └── job-review.md      # AI review input, output schema, prompt, fake adapter
└── tasks.md               # /speckit-tasks
```

### Source Code (repository root)

```text
app/
├── (app)/jobs/page.tsx                    # preferences, Find jobs, ranked list (maxDuration = 60)
├── (app)/jobs/[id]/page.tsx               # one found job
├── (app)/dashboard/page.tsx               # + "Find matching jobs"
└── actions/jobs.ts                        # savePreferences, findJobs, tailorFoundJob

components/jobs/                           # PreferencesForm, FindJobsButton, JobList, JobCard,
                                           # JobDetails, MatchExplanation, SearchStatus
components/ui/MatchScore.tsx, Tag.tsx      # from design/screens.jsx
components/auth/TopNav.tsx                 # + Jobs link

db/
├── schema.ts                              # + 5 tables; tailored_resumes source-job columns
└── queries/{jobs,job-postings}.ts

lib/
├── ai/index.ts                            # getAiClient({ model }) override (003 file)
├── ai/fake.ts                             # job_review answers (003 file)
├── env.server.ts                          # + JOB_SOURCES, JOBS_AI_MODEL
└── jobs/
    ├── types.ts  constants.ts  messages.ts  result.ts  schemas.ts   # preferences schema
    ├── companies.ts               # team-kept company boards
    ├── fetch.server.ts            # PoliteFetch: robots, User-Agent, delay, timeout, size; fake mode
    ├── html-to-text.ts  dedupe.ts  role-kind.ts
    ├── sources/{greenhouse,lever,remoteok,arbeitnow,index}.ts
    ├── refresh.server.ts          # stale check, locks, cache replace
    ├── candidates.ts              # terms, filters, code score
    ├── review-input.ts  review-prompt.ts  review-schema.ts  review.ts   # rounds and checks
    └── search.server.ts           # the whole search pipeline

lib/resume/generate.server.ts              # + sourceJob option (003 file)
db/queries/resumes.ts                      # + source-job columns in upsertUnsaved (003 file)
components/resume/*                        # + "Made for" line (003 files)

scripts/check-job-sources.mts              # manual live check (npm run check:job-sources)
scripts/eval-jobs.eval.ts                  # manual review-prompt evaluation (npm run eval:jobs)

tests/
├── unit/        jobs-fetch, jobs-source-{greenhouse,lever,remoteok,arbeitnow}, html-to-text,
│                jobs-dedupe, jobs-candidates, jobs-review, jobs-privacy, match-score
├── integration/ jobs-rls, job-search, job-search-limit, job-postings-cache
├── e2e/         jobs-search, jobs-description, jobs-tailor, jobs-failures
└── fixtures/jobs/                          # fake saved responses per source, robots files
```

**Structure Decision**: The same single Next.js project, mirroring 003: `app/actions/jobs.ts`, `db/queries/jobs*.ts`, `lib/jobs/*`, `components/jobs/*`. Everything that decides what is fetched, kept or shown (`fetch` rules, adapters, `candidates`, `review` checks, `html-to-text`, `dedupe`) is pure or takes its I/O as a parameter, and is unit-tested without the network, the database or the AI.

## Build order

1. **Spec sync** (Principle VII): add the source-job columns to 003's spec (FR-024 cross-reference) and data model.
2. **Check sources** (T000): re-read each source's terms and `robots.txt`, confirm the company tokens, and record the Groq limits for `JOBS_AI_MODEL`.
3. **Data layer**: the tables and migration; the RLS integration suite first (`jobs-rls.int.test.ts`), including "no insert or update as the user" for the server-only tables.
4. **Fetching**: `PoliteFetch` with failing unit tests first; fake mode; then each adapter against its fixtures; `html-to-text`, `dedupe`, `role-kind`; the cache refresh.
5. **Matching core (pure)**: `candidates`, `review-input`, `review-schema`, `review` checks, with failing unit tests first; the fake AI's `job_review` answers.
6. **Per user story, in priority order**: US1 search (pipeline, limit, running state, list), US2 description, US3 tailor (003 changes), US4 preferences. For each: failing integration and e2e tests, then implement until they pass.
7. **Final pass**: full test suite, quickstart walkthrough, token guard, `check:job-sources` and `eval:jobs` once, results in the PR.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Shared posting cache with lazy refresh | Fetch each source at most twice a day however many users search (Constitution VI), and keep searches within 60 s (§R3) | Fetching live per search: 20+ requests at 1 s each per search; slow and impolite |
| Server-only writes for searches and found jobs | Users could otherwise erase their daily usage or insert jobs the AI never reviewed | Owner insert and update policies: bypass the limit and the review |
| A second AI model setting (`JOBS_AI_MODEL`) | Groq's per-minute token limit is per model; sharing the tailoring model makes a search and a tailoring in the same minute fail (§R6) | One model for both: review rounds would starve tailoring of its quota |
| Fake job-source mode | CI runs every flow against saved responses without touching live sites (Constitution VI) | Live sources in tests: flaky, impolite, and results change daily |
| `robots-parser` dependency | Correct robots matching (wildcards, precedence, groups) is required by Constitution VI | Hand-written parser: easy to get subtly wrong, and more code to test |

## Post-Design Constitution Re-check

After data-model.md and the contracts:

- **Truthfulness**: `found_jobs.matches` stores profile ids and labels taken from the profile, never AI text; the review schema has no field where the AI can describe the person except `reason`, which is labelled as its reading of the posting and checked for refs.
- **RLS**: all five new tables have RLS; `job_postings` and `job_source_state` have no policies at all; `job_searches` and `found_jobs` have owner select only; `job_preferences` has owner select, insert, update and delete.
- **Privileged access**: every `adminDb` call is a named function in `db/queries/jobs.ts` or `job-postings.ts` taking the user id from the session.
- **Privacy**: sources never receive user data (feeds are fetched whole and filtered locally); the review input builder is the only path to the AI and is unit-tested against contact markers and UUIDs.
- **Scraping**: every request goes through `PoliteFetch`; a unit test fails if an adapter calls `fetch` directly.
- **Cost**: limits and the separate model keep the review within the free tier; quota errors fall back to code-ranked results.
- **Dependencies**: one new package, justified and pinned to a release more than two weeks old.

**PASS**.
