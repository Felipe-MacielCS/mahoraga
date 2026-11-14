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

`npm run check:job-sources` fetches each live source once and prints posting counts and drops per source (research §R9). Run it before a demo and when an adapter changes. Never in CI.

## 3. Automated tests

```bash
npm run typecheck && npm run lint
npm test            # unit + integration
npm run test:e2e
```

| Requirement | Test |
|-------------|------|
| FR-004, SC-006: robots, User-Agent, delay, 4xx/5xx robots | unit `jobs-fetch.test.ts` (fake fetch, fake timers) |
| FR-004a: each source against saved responses | unit `jobs-source-<source>.test.ts` |
| FR-006, FR-007: required fields, plain text, no script | unit `html-to-text.test.ts`, adapter tests |
| FR-008: duplicates | unit `jobs-dedupe.test.ts` |
| FR-009, FR-017, FR-027, FR-028: filters and code score | unit `jobs-candidates.test.ts` |
| FR-014a to d, FR-016, SC-003, SC-003a: review checks, rounds, unavailable AI | unit `jobs-review.test.ts`; integration `job-search.int.test.ts` |
| FR-011, FR-012: one running search, daily limit | integration `job-search-limit.int.test.ts` |
| FR-022, SC-008: own data only, no user writes to server-only tables | integration `jobs-rls.int.test.ts` |
| FR-005: no personal data to sources or AI | unit `jobs-privacy.test.ts` (request URLs and AI input contain no contact markers or UUIDs) |
| US1, US4 | e2e `jobs-search.spec.ts` |
| US2 | e2e `jobs-description.spec.ts` |
| US3, FR-023 to FR-026 | e2e `jobs-tailor.spec.ts` |
| Edge cases: a source down, AI quota, nothing found | e2e `jobs-failures.spec.ts` |

## 4. Before the pull request

- `npm run eval:jobs` once against Groq with fake profiles and saved postings; paste the kept/rejected counts and timings in the PR.
- `npm run check:job-sources` once; paste the counts per source.
- List every file outside this feature that changed (003's resume pipeline and pages, `lib/ai`, the top bar and dashboard) and why.
