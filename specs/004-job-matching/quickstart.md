# Quickstart: Job Matching

How to run and check the feature. Details are in [data-model.md](./data-model.md) and [contracts/](./contracts/).

## 1. Setup

```bash
npx supabase start
npx supabase migration up --local   # adds the job tables
npm install                         # adds robots-parser
```

`.env.local`:

| Variable | Value |
|----------|-------|
| `JOB_SOURCES` | `fake` (saved fixtures, no network) or `live` (the real job boards) |
| `JOBS_AI_MODEL` | `openai/gpt-oss-20b` (the review model; its own free per-model quota, research §R6) |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` | as in 003; `AI_PROVIDER=fake` needs no key |

CI and Playwright always run with `JOB_SOURCES=fake` and `AI_PROVIDER=fake`.

## 2. Try it by hand

1. `npm run seed:demo`, then sign in as `demo@example.test` (003 quickstart).
2. Open **Jobs** in the top bar. Set a location or "Remote only", and pick "Internship".
3. **Find jobs**. Expect the wheel loader with round progress, then a ranked list with match meters.
4. **Read job description** on a job: details, "Why it fits" naming only things in the profile, gaps, the description as text, and **View original posting** opening the source in a new tab. **Back** returns to the same card.
5. **Tailor resume**: lands on `/resumes/new` with a generated resume; **Save** suggests the job's company and title; the resume shows "Made for: …".
6. With `JOB_SOURCES=live`, run once and check the server log shows one fetch per source and robots check per host, never more than once per 12 hours.

`npm run check:job-sources` fetches each live source once and prints posting counts and drops per board (research §R9). Run it before a demo and when an adapter changes. Never in CI. `npm run eval:jobs` checks the review prompt against Groq with fake profiles (contracts/job-review.md).

## 3. Automated tests

```bash
npm run typecheck && npm run lint
npm test            # unit + integration
npm run test:e2e
```

| Requirement | Test |
|-------------|------|
| FR-004, SC-006: robots, User-Agent, delay, 4xx/5xx robots, timeout, size, fake mode; no `fetch(` in adapters | unit `jobs-fetch.test.ts` (fake fetch, fake timers) |
| FR-004a, FR-006: each source against saved responses | unit `jobs-source-{greenhouse,lever,remoteok,arbeitnow}.test.ts` |
| FR-007: plain text, no script | unit `html-to-text.test.ts`, adapter tests; e2e `jobs-description.spec.ts` |
| FR-008: duplicates; role kinds | unit `jobs-dedupe.test.ts`, `jobs-role-kind.test.ts` |
| FR-009, FR-017, FR-027, FR-028: filters and code score | unit `jobs-candidates.test.ts` |
| FR-014a to d, FR-016, SC-003, SC-003a: review checks, limits in code, rounds, unavailable AI | unit `jobs-review.test.ts`, `ai-adapter.test.ts`; integration `job-search.int.test.ts` |
| FR-011, FR-012: one running search, daily limit, all-sources-failed doesn't count | integration `job-search-limit.int.test.ts` |
| R3: shared cache, 12 h freshness, one fetch for two searches, failures keep postings, robots stored | integration `job-postings-cache.int.test.ts` |
| FR-022, SC-008: own data only, no user writes to server-only tables | integration `jobs-rls.int.test.ts` |
| FR-005: no personal data to sources or AI | unit `jobs-privacy.test.ts` |
| FR-015: meter with the level in words | unit `match-score.test.ts` |
| Preferences validation, messages | unit `jobs-schemas.test.ts` |
| US1 | e2e `jobs-search.spec.ts` |
| US2, FR-020, FR-021 | e2e `jobs-description.spec.ts` |
| US3, FR-023 to FR-026, SC-004 | e2e `jobs-tailor.spec.ts`; integration `resume-source-job.int.test.ts` |
| US4 | e2e `jobs-preferences.spec.ts` |
| Edge cases: a source down, every source down, AI quota, search in progress, daily limit | e2e `jobs-failures.spec.ts` |

## 4. Before the pull request

- `npm run eval:jobs` once against Groq with fake profiles and saved postings; paste the kept/rejected counts and timings in the PR.
- `npm run check:job-sources` once; paste the counts per source.
- List every file outside this feature that changed (003's resume pipeline and pages, `lib/ai`, the top bar and dashboard) and why.
