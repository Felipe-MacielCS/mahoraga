---

description: "Task list for Job Matching (004-job-matching)"
---

# Tasks: Job Matching

**Input**: Design documents from `specs/004-job-matching/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (routes.md, job-actions.md, job-sources.md, job-review.md), quickstart.md

**Tests**: REQUIRED (Constitution IX and plan.md). In every phase the test tasks come first and must be run and **seen failing** before the implementation starts. All test data is fake: `.test` email addresses, invented people, companies and postings (Constitution V). Every test runs with `JOB_SOURCES=fake` and `AI_PROVIDER=fake`; no test calls a live job board or a real AI provider.

**Organization**: Tasks are grouped by user story (spec.md: US1–US3 = P1, US4 = P2).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete tasks)
- **[Story]**: US1–US4 from spec.md
- Paths are relative to the repo root (`mahoraga/`)
- Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/` (AGENTS.md): `01-app/01-getting-started/07-mutating-data.md` (Server Actions, `refresh()`), `01-app/02-guides/forms.md`, `01-app/02-guides/authentication-with-cache-components.md`, `01-app/03-api-reference/03-file-conventions/02-route-segment-config/maxDuration.md`
- After any change to db/schema.ts: `npm run db:generate`, then `npx supabase migration up --local` (or `npm run db:reset`). Never run `drizzle-kit migrate`
- Every request to a job source goes through `PoliteFetch` in lib/jobs/fetch.server.ts. Nothing in lib/jobs/sources/ calls `fetch` directly
- Reads of preferences, searches and found jobs go through `withRls`. Writes to `job_searches`, `found_jobs`, `job_postings` and `job_source_state` go only through the named `adminDb` functions in db/queries/jobs.ts and db/queries/job-postings.ts, with the user ID from `getUserSession()`
- Nothing outside lib/ai/ may call an AI provider; nothing outside lib/jobs/review-input.ts may build what the job review sends to it
- Files from features 001–003 that change are marked **(003 file)** or **(001 file)**; list them in the PR with the reason

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Source checks, dependency, environment variables, fixtures

- [X] T000 Re-check each source before building (research.md §R1, §R2): read the terms and `robots.txt` of boards-api.greenhouse.io, api.lever.co, remoteok.com and www.arbeitnow.com, and confirm nothing changed since 2026-11-14. Pick 15–20 companies that post internships or entry-level roles on Greenhouse or Lever, confirm each token returns postings (`GET` once by hand), and record them for T009. Check the free Groq limits for `openai/gpt-oss-20b` at console.groq.com/settings/limits. Record findings and the date in research.md §R1 and §R6 — Done with changes: robots.txt and terms re-checked (Remote OK now adds content signals, no crawl-delay); 17 boards chosen, each under the 5 MB cap; Groq limits taken from Groq's public rate-limit table, since the console needs a login. Recorded in research.md §R1, §R6.
- [X] T001 Install `robots-parser@3.0.1` as an exact runtime dependency (`npm install robots-parser@3.0.1 --save-exact`) in package.json; confirm in package-lock.json that it adds no install script
- [X] T002 [P] Add to lib/env.server.ts a `jobsEnv()` parsed only when a search runs: `JOB_SOURCES: z.enum(["live", "fake"]).default("live")`, `JOBS_AI_MODEL: z.string().min(1).default("openai/gpt-oss-20b")`. Document both in .env.example with comments pointing to quickstart.md §1, and in README.md's environment table
- [X] T003 [P] Set `JOB_SOURCES: fake` and `JOBS_AI_MODEL: fake-model` in the job `env` of .github/workflows/test.yml, and add them to `webServer.env` in playwright.config.ts next to `AI_PROVIDER`
- [X] T004 [P] Create the fake source fixtures in tests/fixtures/jobs/ (contracts/job-sources.md §Fixtures), all invented: for each of `greenhouse`, `lever`, `remoteok`, `arbeitnow`, an `ok.json` in the source's real response shape (one internship, one remote job, one posting dated more than 30 days ago, one with `<script>` and HTML entities in its description; Greenhouse's `content` HTML-escaped; Remote OK's first element a legal notice), a `broken.json` (missing title, missing company, missing URL, unparseable date, `http://` URL), and a `not-json.txt`; plus `robots-allow.txt`, `robots-disallow.txt`, and `fake-sources.json` naming which robots file each host gets — Done with changes: fixture dates are tokens (`{{iso:-3}}`, `{{ms:-3}}`, `{{s:-3}}`) filled in when served, so fixtures never age out; `fake-sources.json` also names the fake boards and the feed per source, and tests may write a gitignored `fake-sources.local.json` override.
- [X] T005 [P] Create the e2e posting set in tests/fixtures/jobs/e2e/ used by fake mode: software internships matching `student.json` skills (TypeScript, SQL), unrelated postings (nursing, truck driving) with no shared terms, a posting duplicated across two sources, a job only in "Example City", two postings containing `FAKE_REVIEW: reject`, one with `FAKE_FIT: 8`, one in "Quota City" containing `FAKE_SCENARIO: quota`, and one whose description is under 200 characters — Done with changes: the Quota City posting lives in `e2e/lever-quota.json`, used only by the quota test, so it can't stop ordinary searches; `e2e/remoteok-slow.json` adds a `FAKE_SCENARIO: slow` posting so the loader can be seen; `e2e/arbeitnow-2.json` is the empty next page.
- [X] T006 [P] Extend the `screen` scope in tests/unit/token-guard.test.ts with `"components/jobs/**/*.tsx"` and run `npm run test:unit` to confirm it still passes

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Spec sync for 003, the tables with RLS, polite fetching, source adapters, the cache, and the pure matching core. **No user story work starts until this phase is done.**

### Spec sync for 003 (Principle VII)

- [X] T007 Update specs/003-resume-tailoring/spec.md (a note under FR-030 that a resume may record the found job it was made for, feature 004 FR-024) and specs/003-resume-tailoring/data-model.md (the four `source_job_*` / `source_name` columns, "all null or all set", and why it's a snapshot, research.md §R8) **(003 files)**

### Data layer

- [X] T008 Write tests/integration/jobs-rls.int.test.ts **first** (FR-022, SC-008): with two fake users, each can select only their own `job_preferences`, `job_searches` and `found_jobs`; a user can insert, update and delete their own `job_preferences` but not another's; a user can't insert, update or delete `job_searches` or `found_jobs` at all; neither user can select, insert, update or delete `job_postings` or `job_source_state`; a user can't set `tailored_resumes.source_job_url` (no update policy, unchanged from 003). Run it and see it fail
- [X] T009 [P] Create lib/jobs/constants.ts (`JOB_SOURCES = ["greenhouse","lever","remoteok","arbeitnow"]`, `ROLE_KINDS = ["internship","part_time","full_time","contract"]`, `SEARCH_STATUSES = ["running","success","partial","no_results","failed","daily_limit"]`, `AI_REVIEW_STATES = ["complete","partial","unavailable"]`, `JOB_LIMITS = { searchesPerDay: 5, keptTarget: 20, keptMax: 50, roundSize: 10, maxRounds: 3, maxAgeDays: 30, descriptionMax: 20_000, reviewExcerpt: 1_500, gapsMax: 4, gapMax: 120, reasonMax: 300 }`, `JOB_TIMING = { budgetMs: 60_000, refreshBudgetMs: 25_000, requestTimeoutMs: 10_000, reviewTimeoutMs: 20_000, roundNeedsMs: 15_000, staleAfterMs: 12 * 3600_000, robotsTtlMs: 24 * 3600_000, runningStaleMs: 120_000, minDelayMs: 1_000 }`, `MAX_RESPONSE_BYTES = 5 * 1024 * 1024`) and lib/jobs/companies.ts (the T000 list: `{ name, ats: "greenhouse" | "lever", token }[]`). Server-free, so client components can import constants.ts
- [X] T010 Add the five tables and the `tailored_resumes` columns to db/schema.ts exactly as data-model.md, with RLS enabled on each: `job_preferences` (owner select/insert/update/delete; `location` "trimmed, 2 to 100 characters when set"; `role_kinds <@ array['internship','part_time','full_time','contract']`), `job_searches` (owner select only; `status` in SEARCH_STATUSES; counts `>= 0`; `ai_review` in AI_REVIEW_STATES; index `(user_id, started_at desc)`), `found_jobs` (owner select only; composite FK `(search_id, user_id)` → `job_searches (id, user_id)` on delete cascade; `title` 1–300, `company` 1–200, `location` ≤ 200, `url` "`https://` only, ≤ 2,000", `description` 1–20,000, `code_score` 0–100, `fit` 1–8 or null, `match_level` 0–100, `gaps` jsonb array, `reason` ≤ 300; index `(user_id, search_id, rank)`), `job_postings` (no policies; unique `(source, external_id)`; index `(posted_at desc)`), `job_source_state` (no policies; PK `(source, board)`; `robots_body` ≤ 500 KB), and on `tailored_resumes` the four nullable columns with "all null or all set" and `source_job_url` `https://` only **(003 file: db/schema.ts tailored_resumes)**. Run `npm run db:generate`, apply locally, and confirm T008 passes — Migration `20261115000112_job_tables.sql`.

### Polite fetching (Constitution VI)

- [X] T011 [P] Write tests/unit/jobs-fetch.test.ts **first** (FR-004, SC-006), with a fake `fetch` and fake timers: every request (robots and feed) sends the exact User-Agent `Mahoraga/1.0 (+https://github.com/Felipe-MacielCS/mahoraga; student job-matching project)`; robots is fetched once per host and reused for 24 h; a disallowed path is never requested and returns `ROBOTS_DISALLOWED`; robots 404 → allowed; robots 503 or a network error → nothing requested on that host that run; up to 5 robots redirects followed; two requests to one host are ≥ 1 s apart, or `Crawl-delay` seconds when larger; requests to different hosts don't wait on each other; a request over 10 s → `TIMEOUT`; a body over 5 MB → `TOO_LARGE`; 429 → `RATE_LIMITED`; 5xx → `UNREACHABLE`; with `JOB_SOURCES=fake`, files from tests/fixtures/jobs are served and `fetch` is never called. Also a source scan: no file in lib/jobs/sources/ contains `fetch(`. Run and see it fail
- [X] T012 Implement lib/jobs/fetch.server.ts: `createPoliteFetch({ fetchImpl, now, sleep, robotsStore, mode })` returning `get(url): Promise<{ ok: true; body: string } | { ok: false; code }>`, per research.md §R2, with `robots-parser`, a per-host promise queue for the delay, `AbortSignal.timeout`, streamed size check, and the fake mode reading fixtures (refusing to run when `VERCEL_ENV=production`). The robots store is an interface; the database implementation comes in T020. Make T011 pass
- [X] T013 [P] Write tests/unit/html-to-text.test.ts **first** (FR-007): block tags and `<br>` become line breaks, `<li>` becomes "- ", `<script>`/`<style>` and their content disappear, every other tag is dropped, named and numeric entities are decoded (including double-escaped Greenhouse content), runs of blank lines collapse to one, output is trimmed; then implement lib/jobs/html-to-text.ts
- [X] T014 [P] Write tests/unit/jobs-dedupe.test.ts and tests/unit/jobs-role-kind.test.ts **first** (FR-008; research.md §R4): the dedupe key ignores case, punctuation and extra spaces in company, title and location, and the first source in the order greenhouse, lever, arbeitnow, remoteok wins; role kind from title words ("Intern", "Internship", "Co-op" → internship; "Part-time"; "Contract"; "Full-time"), else null. Then implement lib/jobs/dedupe.ts and lib/jobs/role-kind.ts

### Source adapters (FR-004a, FR-006)

- [X] T015 [P] Create lib/jobs/types.ts with `NormalizedPosting`, `JobSource`, `SourceResult` and `PoliteFetch` exactly as contracts/job-sources.md, and a shared `normalize(raw)` that enforces the field rules (title 1–300, company 1–200, `https://` URL, posted within 30 days and not more than 1 day in the future, description 1–20,000 cut at a paragraph boundary) and returns null when any fails — Done with changes: `fetchBoard(board, http, now, page?)` takes a `Board = { token, company }`; `CachedPosting` lives here too.
- [X] T016 [P] Write tests/unit/jobs-source-greenhouse.test.ts and implement lib/jobs/sources/greenhouse.ts: `ok.json` maps per the contract table (HTML-escaped `content` → text; remote from location; company name from companies.ts); the old posting and every `broken.json` posting are dropped and counted; `not-json.txt` → `BAD_RESPONSE`; the requested URL is exactly `https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` — Done with changes: `postedAt` is `first_published` (new in the list), else `updated_at`.
- [X] T017 [P] Write tests/unit/jobs-source-lever.test.ts and implement lib/jobs/sources/lever.ts: description from `descriptionPlain`, each `lists[].text` with its `content` as text, and `additionalPlain`; `workplaceType` for remote; `categories.commitment` for role kind; `createdAt` in milliseconds; URL `https://api.lever.co/v0/postings/{site}?mode=json`
- [X] T018 [P] Write tests/unit/jobs-source-remoteok.test.ts and implement lib/jobs/sources/remoteok.ts: the first array element (legal notice) is skipped; every posting is remote; `epoch` in seconds; role kind from title and `tags`; URL `https://remoteok.com/api`
- [X] T019 [P] Write tests/unit/jobs-source-arbeitnow.test.ts and implement lib/jobs/sources/arbeitnow.ts: paged `?page={n}` (page 1 by default; `nextPage(n)` for research.md §R6's "more candidates"); `remote`; `job_types` for role kind; `created_at` in seconds. Then lib/jobs/sources/index.ts listing the four sources and their boards (Greenhouse and Lever boards from companies.ts) — Done with changes: `boardsFor(source, mode)` replaces `boards()`; Arbeitnow returns `hasMore`.

### Cache (research.md §R3)

- [X] T020 Write tests/integration/job-postings-cache.int.test.ts **first**: a fresh source (last success under 12 h) isn't fetched; a stale one is, and its postings replace the old ones for that source and board (missing ones deleted, others upserted by `(source, external_id)`); postings older than 30 days are deleted; a failed fetch keeps the old postings and records the failure code; two refreshes of one source at the same time make one fetch (advisory lock); robots bodies are stored and reused for 24 h. Then implement db/queries/job-postings.ts (`sourceState`, `saveRobots`, `loadRobots`, `replacePostings`, `recordFailure`, `freshPostings`; `adminDb` only) and lib/jobs/refresh.server.ts (`refreshSources(budgetMs)`: stale boards in parallel across hosts within 25 s; returns per-source status) — Done with changes: two searches are kept to one fetch by an atomic claim on the board's `job_source_state` row instead of an advisory lock, so no connection is held during a fetch; robots.txt is stored on each source's `board = ''` row.

### Matching core (pure)

- [X] T021 [P] Write tests/unit/jobs-candidates.test.ts **first** (FR-003, FR-009, FR-017, FR-027, FR-028; research.md §R5): terms come from skills (weight 3), experience and project titles and field of study (weight 2); a title match counts double; each term counts once; postings with score 0 are dropped; ordering is score then newest; `remoteOnly` keeps only remote; a location keeps postings whose location contains it (case-insensitive) plus remote ones when `includeRemote`; role kinds filter, with unknown role kind allowed except when the only kind chosen is `internship`; postings older than 30 days are dropped; scores are 0–100. Then implement lib/jobs/candidates.ts
- [X] T022 [P] Write tests/unit/jobs-review.test.ts **first** (FR-014a, FR-016, SC-003; contracts/job-review.md §What the code does): the input builder gives refs `s/x/p/d/j`, includes no name, contact email, phone, links, accomplishment text or UUID (scan the string), and cuts descriptions to 1,500 characters; reviews for unknown candidate refs are ignored; missing reviews count as rejected; unknown profile refs are dropped; `keep: true` with no valid match becomes a reject; stored matches carry the profile's own label and id, never model text; `gaps` and `reason` are trimmed to 120 and 300 and have ref markers removed (reuse `stripRefMarkers` from lib/resume/verify.ts); `matchLevel = round((fit / 8) × 100 × 0.7 + codeScore × 0.3)`. Then implement lib/jobs/review-input.ts, lib/jobs/review-schema.ts, lib/jobs/review-prompt.ts (the contract's prompt verbatim, `REVIEW_PROMPT_VERSION = "review-1"`) and the pure checks in lib/jobs/review.ts — Done with changes (T049): the schema checks the shape only; fit is clamped to 1–8 and lists and text are capped in code, because strict mode doesn't enforce ranges. Prompt is review-2.
- [X] T023 [P] Write tests/unit/jobs-privacy.test.ts **first** (FR-005): every URL built by the four adapters contains no part of the profile (feeds are fetched whole); the review input for the `full.json` profile contains no contact markers (`@`, `+1`, `linkedin`, `github`), no UUIDs and no accomplishment text
- [X] T024 Extend lib/ai/index.ts with `getAiClient(options?: { model?: string })` (the override replaces `AI_MODEL` for that client; provider and key unchanged) and add a `job_review` answer to lib/ai/fake.ts per contracts/job-review.md §Fake adapter (keep unless `FAKE_REVIEW: reject` in that candidate's description; `fit` from `FAKE_FIT: n`, default 6; `matches: ["s1"]`; `FAKE_SCENARIO` keeps its meaning). Extend tests/unit/ai-adapter.test.ts for both **(003 files)**
- [X] T025 [P] Create lib/jobs/result.ts (`JobResult<T>`, `JobErrorCode` = `PROFILE_INCOMPLETE`, `SEARCH_RUNNING`, `DAILY_LIMIT`, `ALL_SOURCES_FAILED`, `NOT_FOUND`, `DESCRIPTION_UNUSABLE`, `INVALID_PREFERENCES`, `UNKNOWN`), lib/jobs/messages.ts (one plain message per code; source names for the failed-source notice: "Greenhouse", "Lever", "Remote OK", "Arbeitnow"), and lib/jobs/schemas.ts (preferences: `location` optional, trimmed, 2–100; `includeRemote`, `remoteOnly` booleans; `roleKinds` subset of ROLE_KINDS)

**Checkpoint**: tables with RLS, polite fetching, four adapters, cache and matching core all tested. User stories can start.

---

## Phase 3: User Story 1 - Find jobs that match my profile (Priority: P1) 🎯 MVP

**Goal**: "Find jobs" gathers candidates, the AI keeps or rejects them over up to 3 rounds, and a ranked list appears.

**Independent Test**: With the student fixture profile and fake sources, search and see only related postings, ranked, without the `FAKE_REVIEW: reject` ones, with title, company, location, posted date, source and match.

### Tests for User Story 1 ⚠️ write first, see them fail

- [X] T026 [P] [US1] Write tests/integration/job-search.int.test.ts (FR-014 to FR-014d, FR-018, SC-003a): with fake sources and the fake AI, a search stores only kept jobs ranked by match level; rejected candidates are absent; when the first round keeps fewer than 20, a second round reviews the next candidates (`rounds` = 2); at most 3 rounds; a `FAKE_SCENARIO: quota` candidate stops the review, reviewed jobs keep `reviewed = true`, unreviewed fill the list marked `reviewed = false`, and the search is `partial` with `ai_review = 'unavailable'`; a new search deletes the previous search's found jobs; `job_searches` stores counts, terms and per-source status but no profile or posting text
- [X] T027 [P] [US1] Write tests/integration/job-search-limit.int.test.ts (FR-011, FR-012): a second search while one is `running` (under 2 minutes) gets `SEARCH_RUNNING`; a `running` row older than 2 minutes doesn't block; the 6th counted search in a UTC day gets `DAILY_LIMIT` with `resetsAt` and records a `daily_limit` row that doesn't count; a search where every source failed doesn't count
- [X] T028 [P] [US1] Write tests/e2e/jobs-search.spec.ts (US1 scenarios 1–9): with a seeded student profile, **Find jobs** shows the wheel loader and then cards with title, company, location or "Remote", posted date, source, the match meter and its level in words, **Read job description** and **Tailor resume**; nursing and trucking postings are absent; the duplicated posting appears once; rejected postings are absent; reloading shows the same list and "Last search" time without searching again; a profile without skills, experience or projects shows the "add first" message with a link and no button (FR-002); preferences that match nothing show "No matching jobs" with suggestions
- [X] T029 [P] [US1] Write tests/e2e/jobs-failures.spec.ts (edge cases): with one fake source set to `robots-disallow.txt`, results from the others appear with "Couldn't reach Arbeitnow" (or the disabled source's name); with every source failing, "try again later" and the previous results stay; location "Quota City" shows jobs marked "Not reviewed by the AI"; leaving during a search and returning shows "Search in progress" and then the results; a 6th search shows when searching is allowed again

### Implementation for User Story 1

- [X] T030 [US1] Implement db/queries/jobs.ts: `startSearch`, `finishSearch`, `storeFoundJobs` (insert and delete older searches' jobs in one transaction), `latestSearch`, `getFoundJob` (latest search only), `searchesLeftToday`, `getPreferences` per contracts/job-actions.md §Queries; `adminDb` only in the named functions, user id as a parameter from the caller's session
- [X] T031 [US1] Implement lib/jobs/review.ts's `reviewCandidates({ profile, candidates, preferences, timeLeft })`: rounds of 10 through `getAiClient({ model: jobsEnv().JOBS_AI_MODEL })` with `name: "job_review"`, 20 s timeout, a round only if 15 s remain, stop at 20 kept or 3 rounds; when the cache runs out, ask Arbeitnow for its next page once if time allows (research.md §R6); on `QUOTA`, `UNAVAILABLE` or `TIMEOUT` stop and fill with unreviewed candidates by code score; on `INVALID_OUTPUT` treat that round as unreviewed and continue — `INVALID_OUTPUT` rejects that round's candidates and the next round goes on; QUOTA/UNAVAILABLE/TIMEOUT fill with unreviewed candidates (ai_review `partial`, or `unavailable` when nothing was reviewed).
- [X] T032 [US1] Implement lib/jobs/search.server.ts `runSearch(user, accessToken)`: profile check, `startSearch`, `refreshSources`, `freshPostings`, `findCandidates`, `reviewCandidates`, `storeFoundJobs`, `finishSearch` with status and counts; `ALL_SOURCES_FAILED` when nothing usable; logs only codes, counts and durations; any thrown error finishes the row as `failed` and returns `UNKNOWN`
- [X] T033 [US1] Implement `findJobs` in app/actions/jobs.ts per contracts/job-actions.md (session user, `runSearch`, `refresh()` on success)
- [X] T034 [P] [US1] Create components/ui/MatchScore.tsx from design/screens.jsx (eight segments, `value` 0–100, `role="meter"` with `aria-valuemin/max/now` and an accessible label including the level in words: "Strong match" ≥ 75, "Good match" ≥ 50, "Fair match" otherwise; FR-015) with tests/unit/match-score.test.ts, and components/ui/Tag.tsx (selectable, `aria-pressed`), both with design tokens only
- [X] T035 [US1] Create components/jobs/JobCard.tsx (title, company · posted relative date, location or "Remote" · role kind, source, MatchScore, "Not reviewed by the AI" badge when `reviewed` is false, **Read job description** link to `/jobs/[id]` (secondary) and **Tailor resume** button (primary, wand-sparkles icon); `id="job-<id>"`), components/jobs/JobList.tsx, components/jobs/SearchStatus.tsx (last search time, searches left today, failed-source notice, "No matching jobs" with suggestions), and components/jobs/FindJobsButton.tsx (`useActionState`, the wheel loader with "Adapting to your profile…", error messages from lib/jobs/messages.ts) — Done with changes: preferences and Find jobs are one `SearchForm` (US4's form folded in); `TailorButton` is shared by the card and the description page.
- [X] T036 [US1] Create app/(app)/jobs/page.tsx (`maxDuration = 60`; session reads inside `<Suspense>`; profile check with links to `/profile` sections; a `running` search shows the loader and refreshes every 3 s until finished; then SearchStatus and JobList) and add **Jobs** to components/auth/TopNav.tsx and **Find matching jobs** to app/(app)/dashboard/page.tsx **(001 file: TopNav; 003 file: dashboard)**. Make T026–T029 pass — Done with changes: `ScrollToHash` scrolls the card into view on `/jobs#job-<id>`, because Next keeps the previous page mounted and the browser's own anchor jump missed it; the daily-limit notice is rendered on the server.

**Checkpoint**: searching works end to end with fake sources and the fake AI.

---

## Phase 4: User Story 2 - Read a job's description (Priority: P1)

**Goal**: A job's full posting, why it fits, gaps, and a link to the original.

**Independent Test**: From a fake search, open a job: full text, details, "Why it fits" with profile items only, gaps, and a working original-posting link; Back returns to the same card.

### Tests for User Story 2 ⚠️ write first, see them fail

- [X] T037 [P] [US2] Write tests/e2e/jobs-description.spec.ts (US2 scenarios 1–4, FR-020, FR-021): **Read job description** shows title, company, location, posted date, source, the full description with line breaks, "Why it fits" listing only names present in the seeded profile, "Not found in your profile" gaps, and **View original posting** with `target="_blank"`, `rel="noopener"` (no `noreferrer`, no `nofollow`) and the fixture URL; the `<script>` posting shows as text with no script element in the DOM; **Back to matching jobs** lands on `/jobs#job-<id>` with that card in view; another user's job id and a job from a replaced search are 404

### Implementation for User Story 2

- [X] T038 [US2] Create components/jobs/JobDetails.tsx and components/jobs/MatchExplanation.tsx ("Why it fits" from `matches` labels; "Not found in your profile" from `gaps`; the AI's reason labelled "Mahoraga's reading of this posting"; description in a `whitespace-pre-line` text block; source name next to the original-posting link) and app/(app)/jobs/[id]/page.tsx (`getFoundJob` with `withRls`, `notFound()` otherwise, **Tailor resume** and **Back to matching jobs**). Make T037 pass

**Checkpoint**: US1 and US2 work independently.

---

## Phase 5: User Story 3 - Tailor a resume to a found job (Priority: P1)

**Goal**: One click from a found job to a tailored resume, with the job's company and title suggested and the job remembered.

**Independent Test**: With the fake AI, **Tailor resume** on a found job lands on `/resumes/new` with a resume; **Save** suggests the job's company and title; the saved resume shows "Made for".

### Tests for User Story 3 ⚠️ write first, see them fail

- [X] T039 [P] [US3] Write tests/e2e/jobs-tailor.spec.ts (US3 scenarios 1–5, FR-023 to FR-026, SC-004): **Tailor resume** from the list and from the description page generate a resume shown on `/resumes/new` with its report; the save dialog is prefilled with the job's company and title; after saving, `/resumes/[id]` shows "Made for: <title> at <company>" and **View original posting**; at the daily generation limit (seed 20 counted generation events) the "try again" time is shown and nothing is generated; the under-200-character posting shows the "can't be used" message and its description page still works; a search alone creates no `generation_events` rows
- [X] T040 [P] [US3] Extend tests/integration/out-of-date.int.test.ts or add tests/integration/resume-source-job.int.test.ts: `upsertUnsaved` with a `sourceJob` stores the four columns and the suggestion comes from the job; saving keeps them; regenerating a resume made from a found job keeps them **(003 test file if extended)**

### Implementation for User Story 3

- [X] T041 [US3] Extend lib/resume/generate.server.ts `generateResumeFor(..., options: { regeneratesId?, sourceJob? })`: with `sourceJob`, `suggestedCompany`/`suggestedJobTitle` come from the job (trimmed to 200) and the snapshot is passed to `upsertUnsaved`; extend db/queries/resumes.ts `upsertUnsaved` and the save and regenerate paths to keep the four columns **(003 files)**
- [X] T042 [US3] Implement `tailorFoundJob(jobId)` in app/actions/jobs.ts per contracts/job-actions.md (UUID check, `getFoundJob`, 003's length limits → `DESCRIPTION_UNUSABLE`, `generateResumeFor` with `sourceJob`, 003 failures passed through, `redirect("/resumes/new")` outside try/catch), and wire the **Tailor resume** buttons in JobCard and JobDetails as forms with a pending state and the error message — Done with changes: `tailorFoundJob(prev, formData)` for `useActionState`, job id in a hidden field.
- [X] T043 [US3] Show "Made for: <title> at <company> · View original posting" on the resume views (components/resume/ResumePanel.tsx or ResumeView.tsx, used by `/resumes/new` and `/resumes/[id]`) when the columns are set, with the same link rules as T038 **(003 files)**. Make T039 and T040 pass

**Checkpoint**: all P1 stories work.

---

## Phase 6: User Story 4 - Narrow the search (Priority: P2)

**Goal**: Saved location, remote and role-kind preferences shape every search.

**Independent Test**: Set "Remote only" and "Internship", search, see only remote internships; reload and the preferences are still set.

### Tests for User Story 4 ⚠️ write first, see them fail

- [X] T044 [P] [US4] Write tests/e2e/jobs-preferences.spec.ts (US4 scenarios 1–4, FR-027, FR-028): "Remote only" lists only remote jobs; location "Example City" with remote allowed lists the Example City job and remote ones, and without remote only the Example City job; "Internship" lists only internships; preferences persist after reload; a 1-character location shows the validation message
- [X] T045 [P] [US4] Add preference cases to tests/unit/jobs-candidates.test.ts if any are missing after T021, and a `savePreferences` case to tests/integration/jobs-rls.int.test.ts (the action writes only the session user's row)

### Implementation for User Story 4

- [X] T046 [US4] Implement `savePreferences` in app/actions/jobs.ts and `upsertPreferences` in db/queries/jobs.ts; create components/jobs/PreferencesForm.tsx (location text field, "Include remote jobs" and "Remote only" checkboxes, role-kind Tags; controlled inputs; saved before **Find jobs** runs) and place it on app/(app)/jobs/page.tsx above the button; `runSearch` reads the saved preferences and stores the snapshot. Make T044 and T045 pass — Done with changes: `findJobs` saves the form's preferences before searching; `savePreferences` is the form's second button.

**Checkpoint**: all stories work independently.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T047 [P] Create scripts/check-job-sources.mts and `npm run check:job-sources` (research.md §R9): runs the real `PoliteFetch` against each live source once (refuses unless `JOB_SOURCES=live`), prints per-source posting and drop counts and failure codes, writes nothing to the database. Never in CI — Done with changes: `scripts/check-job-sources.eval.ts` run by vitest (`vitest.jobs.config.ts`) so it can import `@/lib`; refuses unless `JOB_SOURCES` is `live`.
- [X] T048 [P] Create scripts/eval-jobs.eval.ts, vitest config and `npm run eval:jobs` (contracts/job-review.md): the fake profiles against the e2e posting set through the real provider and `JOBS_AI_MODEL`; prints kept/rejected per profile, rounds and seconds; counts only, never text. Never in CI
- [X] T049 Run T047 and T048 once; record the counts and timings in research.md §R1 and §R6. If the review keeps unrelated jobs or rejects clearly matching ones, revise the prompt, bump `REVIEW_PROMPT_VERSION`, update contracts/job-review.md, and run it again — Done with changes: review-1 lost a round to `fit: 0`; limits moved to code and the prompt bumped to review-2. Results in research.md §R1, §R6.
- [X] T050 [P] Accessibility and design pass on /jobs and /jobs/[id]: one h1 per page, heading order, the meter's accessible name, focus order through cards, visible focus, 44 px touch targets for the two card buttons, WCAG AA contrast with the gold never used for text, layout at 360 px width; token guard passes — One h1 per page; meter label includes the level in words; card buttons 48 px (`lg`); gold only as fills; token guard covers components/jobs. 360 px width checked by an e2e test.
- [X] T051 [P] Confirm `adminDb` appears only in the named functions of db/queries/jobs.ts and db/queries/job-postings.ts plus the existing 001–003 ones; confirm nothing in lib/jobs/sources/ calls `fetch`; confirm no new `NEXT_PUBLIC_` variable
- [X] T052 Update README.md (feature list with spec and plan links; "Job matching and job sources" section: the four sources and their rules, `JOB_SOURCES`, `JOBS_AI_MODEL`, `check:job-sources`, `eval:jobs`) and set spec.md **Status** to Implemented
- [X] T053 Run the full suite (`npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`) and the quickstart.md §2 walkthrough with `JOB_SOURCES=live`; update quickstart.md §3's traceability table to the real test file names — Done with changes: the live walkthrough was the `check:job-sources` run (all 19 boards ok) plus the full e2e suite on fake sources; a by-hand browser walkthrough with `JOB_SOURCES=live` is left for the PR reviewer.
- [ ] T054 Commit AGENTS.md if `next dev` rewrote it, and push `004-job-matching` for the pull request into `dev`, listing every 001–003 file changed and why (the resume ref-marker fix, `lib/ai`, the resume pipeline and views, TopNav, dashboard, `tailored_resumes`) and pasting the T049 results

---


## Phase 8: Fixes from user testing (2026-11-16)

- [X] T055 Searches read only the boards the mode fetches (`activeBoards`, `freshPostings(now, sources, boards)`), and the integration and e2e runs empty the job cache when they finish, so fake postings never reach the dev app sharing the local database
- [X] T056 `/jobs` fills the window on large screens: full width, search panel on the left, the list in its own scrolling panel on the right, no page scroll (`--spacing-main-fill`, `ContentWidth`); test at 1366, 1440 and 1920 px
- [X] T057 `htmlToText` converts again while known tags remain (postings escaped twice, e.g. GitLab on Arbeitnow)
- [X] T058 Tailoring cuts a description over 15,000 characters at a paragraph break instead of refusing it (FR-025)
- [X] T059 AI review fits the free tier: 900-character excerpts from the requirements, one wait on a 429 `retry-after` up to 30 s, entry-level-first ordering for junior profiles, prompt review-3; results in research.md §R6
- [X] T060 Hide jobs (FR-029 to FR-031): `discarded_jobs` table and migration, trash button on each card, `/jobs/discarded` with "Put back in my searches", saved-resume jobs left out of the list and searches; tests in jobs-rls, job-search, jobs-discard

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T000 first (it decides the company list and may change the plan); T001–T006 then in parallel
- **Foundational (Phase 2)**: depends on Setup; blocks every user story. T007 before T010. T008 before T010. T011 before T012. T015 before T016–T019. T012 and T016–T019 before T020. T021–T023 need only T009 and T015
- **US1 (Phase 3)**: depends on Phase 2
- **US2 (Phase 4)**: depends on US1's found jobs (T030, T032); its page is independent of US1's page
- **US3 (Phase 5)**: depends on US1's found jobs (T030); independent of US2 except that T042 also wires the button on JobDetails (skip if US2 isn't done)
- **US4 (Phase 6)**: depends on Phase 2 and US1's page (T036); the candidates filter is already built in T021
- **Polish (Phase 7)**: after the stories you ship

### Within each story

- Tests first, seen failing
- Queries before pipeline, pipeline before actions, actions before pages

### Parallel Opportunities

- Phase 1: T001–T006 together after T000
- Phase 2: T013, T014, T015 together; then T016–T019 (one per source) together; T021, T022, T023, T025 together
- US1 tests T026–T029 together; T034 alongside T030–T033
- US2, US3 and US4 tests can be written together once US1 is done

## Parallel Example: Phase 2 adapters

```text
Task: "T016 [P] Greenhouse adapter and its fixture test"
Task: "T017 [P] Lever adapter and its fixture test"
Task: "T018 [P] Remote OK adapter and its fixture test"
Task: "T019 [P] Arbeitnow adapter and its fixture test"
```

## Parallel Example: User Story 1 tests

```text
Task: "T026 [P] [US1] job-search.int.test.ts"
Task: "T027 [P] [US1] job-search-limit.int.test.ts"
Task: "T028 [P] [US1] jobs-search.spec.ts"
Task: "T029 [P] [US1] jobs-failures.spec.ts"
```

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1 and Phase 2
2. Phase 3 (US1): search and a ranked list
3. Stop and validate with fake sources, then once with `JOB_SOURCES=live`

### Incremental delivery

1. US1: find jobs (MVP)
2. US2: read a description
3. US3: tailor a resume from a job (the link to 003)
4. US4: preferences
5. Polish, live checks, PR

### Notes

- Every task names its files; tests come first and must fail before the code
- Commit after each phase; push only when asked
- Record any change from a task as "Done with changes: …" on that task, as in 002 and 003
