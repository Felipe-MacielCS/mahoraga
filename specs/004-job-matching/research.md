# Research: Job Matching

Decisions behind [plan.md](./plan.md). Each section: decision, rationale, alternatives rejected. Sources were checked on 2026-11-14; terms and `robots.txt` files change, so task T000 checks them again before implementing.

## R1. Job sources (FR-004, FR-004a, Constitution VI)

- **Decision**: four sources in two kinds, each behind one adapter:

  | Kind | Source | Endpoint | Terms and robots (2026-11-14) |
  |------|--------|----------|-------------------------------|
  | Company career board | **Greenhouse** job boards | `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` | Docs: "Job Board data is publicly available, so authentication is not required for any GET endpoints." `robots.txt` disallows only `/embed/`. |
  | Company career board | **Lever** postings | `GET https://api.lever.co/v0/postings/{site}?mode=json` | Docs show public GETs with no key and warn published postings "may be scraped by third parties". `robots.txt`: `Allow: /`, `Crawl-delay: 1`. |
  | Remote job board | **Remote OK** | `GET https://remoteok.com/api` | Feed's own legal notice: link back to the Remote OK job URL (followed, no `nofollow`) and name Remote OK as the source; don't use its logo. `robots.txt`: `Allow: /`, `Crawl-delay: 1`. |
  | Remote job board | **Arbeitnow** | `GET https://www.arbeitnow.com/api/job-board-api?page={n}` | Free API, "requires no API key"; third-party summaries say it asks for a link back, which the job link provides. `robots.txt` allows everything. |

- **Company list**: Greenhouse and Lever need a board token per company. The team keeps a list in `lib/jobs/companies.ts` (name, ATS, token), starting with 15 to 20 companies known to post internships and entry-level roles. T000 checks that each token returns postings before it is added. Users can't add companies.
- **T000 re-check (2026-11-14)**:
  - `robots.txt` unchanged for Greenhouse (`Disallow: /embed/`), Lever (`Allow: /`, `Crawl-delay: 1`) and Arbeitnow (allows everything). Remote OK's now has no `Crawl-delay` (the 1 s minimum still applies) and adds Cloudflare content signals for `*`: `search=yes, ai-train=no, use=reference`. It says nothing about `ai-input`, which per its own wording "neither grants nor restricts". Mahoraga never trains on postings; it sends a 1,500-character excerpt to the review model and links back to the posting, which fits `use=reference`. The feed's legal notice is unchanged (link back with follow, name Remote OK, no logo). Arbeitnow's `meta.terms`: "free public API… please do not abuse. I would appreciate linking back."
  - **Size**: many large Greenhouse boards return more than the 5 MB cap with `content=true` (Stripe 6.2 MB, Databricks 9.8 MB, Cloudflare 8.5 MB, Anthropic 10.2 MB, Samsara 5.2 MB; Lever's Palantir 5.9 MB and Veeva 12 MB). They are left out rather than raising the cap.
  - **Companies chosen** (each returned postings, most with internship titles): Greenhouse: `airbnb`, `affirm`, `coinbase`, `duolingo`, `figma`, `instacart`, `lyft`, `pinterest`, `reddit`, `robinhood`, `roblox`, `scaleai`, `twitch`; Lever: `matchgroup`, `spotify`, `wealthfront`, `zoox`. 17 boards.
  - **Live check (T049, `npm run check:job-sources`, 2026-11-14)**: all 19 fetch units answered `ok`, each in 1–2 s. Kept / dropped: Greenhouse 758 / 1,341 over 13 boards; Lever 121 / 297 over 4; Remote OK 62 / 35; Arbeitnow 300 / 0 (page 1). Every Remote OK drop was a posting over 30 days old; on the company boards it's the same rule (long-open roles).
  - **Dates**: Greenhouse's list now includes `first_published`, used for `postedAt` (falling back to `updated_at`), so "posted" is the real publish date. Many company-board postings stay open for months, so the 30-day rule drops a large share of them; the remote feeds are mostly days old.
- **Rejected**:
  - **Remotive**: its API docs invite use, but `remotive.com/robots.txt` says `Disallow: /api/*`, and Constitution VI says robots rules win. Its terms also forbid showing jobs "to collect signups", which a sign-in app arguably does.
  - **Ashby** public job posting API: documented and public, but `api.ashbyhq.com/robots.txt` returns 401 and no usage terms are published. Left out for now; it can be a fifth adapter later with no design change.
  - **LinkedIn, Indeed, Glassdoor, Handshake**: their terms forbid automated collection.
  - **HTML scraping of career pages**: the public JSON feeds above carry the same postings, are stable, and are what the boards intend machines to use. Constitution VI's "saved HTML fixtures" rule is met with saved copies of these JSON responses (R9).

## R2. Polite fetching (FR-004, SC-006)

- **Decision**: one fetch helper, `lib/jobs/fetch.server.ts`, used by every adapter:
  - **User-Agent**: `Mahoraga/1.0 (+https://github.com/Felipe-MacielCS/mahoraga; student job-matching project)` on every request, including `robots.txt`.
  - **robots.txt**: fetched per host before the first request, cached in the database for 24 hours (RFC 9309 §2.4), and parsed with **`robots-parser@3.0.1`**. Following RFC 9309: a 4xx means "no rules"; a 5xx or network error means "disallow everything" for that run; up to 5 redirects are followed. A disallowed URL is never requested; the source is reported as failed with code `ROBOTS_DISALLOWED`.
  - **Rate limit**: requests to one host run one at a time, at least `max(crawl-delay, 1 s)` apart. Different hosts run in parallel.
  - **Timeouts and size**: 10 s per request; responses over 5 MB are dropped (the Remote OK feed is about 650 KB).
- **Rationale**: a single helper is the one place reviewers check for Constitution VI, and unit tests prove each rule with a fake `fetch`.
- **Alternatives rejected**: a hand-written robots parser (path matching with `*` and `$`, group selection and longest-match precedence are easy to get subtly wrong; `robots-parser` is small, has no dependencies and is widely used); no robots cache (a request to `robots.txt` before every feed fetch doubles traffic).

## R3. A shared posting cache (FR-004, FR-012, SC-001)

- **Decision**: postings are fetched into a shared `job_postings` table, not per user. A search refreshes a source only if its last successful fetch is older than **12 hours**; otherwise it reads the cache. Refreshes take a per-source advisory lock, so two users searching at once cause one fetch. *Done with changes:* the lock is a claim on the board's `job_source_state` row (an atomic `update … where last_attempt_at is null or older than 1 minute … returning`), so no database connection is held open during a 10-second fetch; the second search reads the cache without waiting. Postings not seen in a fetch, or published more than 30 days ago, are deleted.
- **Rationale**: politeness (each source is fetched at most twice a day however many users search), speed (most searches never wait on a source), and the time budget (R7). Public postings are not user data, so a shared table is fine under Constitution V; users never read it directly (RLS on, no policies; only the server reads it).
- **Alternatives rejected**: fetching live on every search (20+ requests at 1 s each per search, slow and impolite); a scheduled GitHub Actions job to refresh the cache (needs the hosted database URL as a CI secret and a second code path to test; lazy refresh is enough at this scale and can be scheduled later without changing the design).

## R4. Turning postings into clean records (FR-006, FR-007)

- **Decision**: each adapter parses its response with a Zod schema, then maps it to one `NormalizedPosting` shape (`lib/jobs/types.ts`): source, external id, title, company, location, remote flag, role kind, posted date, URL, plain-text description. Postings missing a required field are dropped and counted.
  - **HTML to text**: Greenhouse (HTML-escaped HTML), Remote OK and Arbeitnow send HTML; `lib/jobs/html-to-text.ts` decodes entities, turns block tags and `<li>` into line breaks and "- ", and drops every other tag. Lever's `descriptionPlain` and `lists` are already text. Descriptions are stored and shown as text only; React escapes them, and nothing is ever rendered as HTML.
  - **Role kind**: from Ashby-style fields where present (Lever `categories.commitment`), otherwise from words in the title ("Intern", "Internship", "Part-time", "Contract"). Unknown stays unknown and matches any role-kind preference except "internship only".
  - **Remote**: Remote OK is all remote; Lever `workplaceType`; Arbeitnow `remote`; Greenhouse from the location text ("Remote").
  - **Length**: descriptions over 20,000 characters are cut at a paragraph boundary.
- **Duplicates (FR-008)**: a key of lowercased company, title and location with punctuation and spaces squeezed; the first source wins, in the order Greenhouse, Lever, Arbeitnow, Remote OK (company boards first, since they link straight to the employer).
- **Alternatives rejected**: an HTML sanitizer library that keeps formatting (more dependency and attack surface for little gain; the spec asks for plain readable text).

## R5. Finding candidates in code (FR-003, FR-014, FR-017)

- **Decision**: `lib/jobs/candidates.ts`, pure:
  1. **Terms from the profile**: skill names (weight 3), experience and project titles (weight 2), field of study and credential (weight 2), and words from project skills. Lowercased and normalized like `skillKey`.
  2. **Filters from preferences** (FR-027, FR-028): posted within 30 days; remote only, or location text containing the user's city or region (or remote when remote is allowed); role kinds.
  3. **Score**: for each posting, the sum of term weights found in the title (×2) and description (×1), each term counted once, scaled to 0–100. Postings with score 0 are dropped (FR-017).
  4. **Order**: score, then newest first.
- **Rationale**: free, instant and explainable; it narrows hundreds of postings to the few dozen worth the AI's time, which matters because the AI quota is small (R6).
- **Alternatives rejected**: embeddings or vector search (a new service or model and no free hosting for it); asking the AI to choose search terms (an extra AI call per search for little gain over the profile's own skills and titles).

## R6. The AI review (FR-014a to FR-014d, clarification Q3)

- **Decision**: the code looks and the AI judges, in rounds:
  - **Round**: the next **10** candidates by score go to the AI in **one** request (`name: "job_review"`) with a compact profile (skills, experience and project titles with role types, field of study and credential, each with a short ref like `s1`, `x1`, `p1`, `d1`; no accomplishments text, no contact details, no ids) and each candidate as a short ref (`j1`…`j10`) with title, company, location, role kind and the first 1,500 characters of its description.
  - **Answer** per candidate: `keep` (boolean), `fit` (1–8, the design's eight-segment meter), `matches` (profile refs supporting the fit), `gaps` (up to 4 short requirement phrases from the posting the profile doesn't show), `reason` (one sentence). Schema in [contracts/job-review.md](./contracts/job-review.md).
  - **Checks in code** (Constitution I): unknown candidate refs are ignored; profile refs not in the request are dropped; a `keep` with no valid profile ref becomes a reject (FR-014a); the "why it fits" list shows the profile's own names for the remaining refs, never AI text about the person; `gaps` and `reason` come from the posting side and are shown as plain text labelled as the AI's reading.
  - **More candidates** (FR-014b): if fewer than **20** jobs are kept, another round takes the next 10 candidates; at most **3 rounds** (30 candidates reviewed) per search. When the cached pool runs out first, the search fetches the next Arbeitnow page (its feed is paged) if the time budget allows.
  - **Match level** (FR-014c): `round((fit / 8) × 100 × 0.7 + codeScore × 0.3)`, shown as the eight-segment meter and in words ("Strong", "Good", "Fair").
  - **AI unavailable** (FR-014d): on `QUOTA`, `UNAVAILABLE` or `TIMEOUT`, the search stops reviewing; reviewed jobs keep their review, and the best unreviewed candidates by code score fill the list up to 20, marked "Not reviewed by the AI".
- **Model and quota**: Groq's free tier allows 8,000 tokens per minute **per model** (003 research §R1). One round is about 3,500 tokens in and 700 out, so three rounds in one minute would hit the limit on the tailoring model, and would also eat into the quota tailoring needs. The review therefore uses its own model, set by **`JOBS_AI_MODEL`** (default `openai/gpt-oss-20b`), which has its own per-model limits and is faster. `getAiClient()` gains an optional model override; provider and key stay shared (Constitution IV).
  - **Evaluation (T049, `npm run eval:jobs`, `openai/gpt-oss-20b`)**: review-1 failed one round for the `full` profile: the model gave a rejected job `fit: 0`, outside the schema, and strict mode doesn't enforce ranges, so the whole round was lost. Limits moved into code (fit clamped, lists capped, text trimmed) and the prompt says fit is 1–8 "also for rejected candidates" (review-2). With review-2: student 9 candidates → 8 kept, 1 rejected; experienced 2 → 0 kept; full 9 → 8 kept, 1 rejected; no unrelated or senior posting kept; one round each, 0.4–2 s.
  - **User testing (2026-11-16)**: every live search was rate-limited (HTTP 429, Groq's 8,000 tokens a minute) on round 2, so only round 1 was reviewed and the rest of the list was "Not reviewed by the AI". Fixes: excerpts cut from 1,500 to 900 characters, starting at the requirements heading; a 429 with `retry-after` up to 30 s is waited out once when a round still fits in the budget; for a profile with under three years of professional experience, entry-level titles that match well are reviewed first and senior titles last (ordering only). The model then rejected 27 of 30 jobs for the fake student profile, internships included, over single missing skills, so the prompt became review-3 (missing skills go in gaps; entry-level roles aren't rejected for lack of experience). Live search with the fake student profile: 3 rounds, 30 reviewed, review complete, about 32 s with a fresh cache. One round with review-3: 7 of 10 kept (internships and a working-student role), versus 1 of 10 with review-2. `npm run eval:jobs` with review-3: student 9 → 8 kept, experienced 2 → 0, full 9 → 8; no unrelated or senior posting kept.
  - **T000 (2026-11-14)**: Groq's published free-tier table lists `openai/gpt-oss-20b` at 30 requests per minute, 1,000 per day, 8,000 tokens per minute and 200,000 tokens per day, the same as `openai/gpt-oss-120b` but counted separately.
- **Alternatives rejected**: one AI request per job (50 requests per search; far over the free quota); AI review of every posting in the cache (thousands of tokens per posting); code-only matching (the user chose AI judgment, Q3); reusing the tailoring model (shares its per-minute limit, so a search right before a tailoring would make the tailoring fail).

## R7. Running a search (FR-011, FR-012, SC-001)

- **Decision**: a Server Action, `findJobs`, on `/jobs` with `maxDuration = 60`:
  1. Profile check (FR-002), then `startSearch` under a per-user advisory lock: refuses if a search is `running` (started under 2 minutes ago) or 5 searches already ran today (UTC), and otherwise inserts a `running` row (writes with `adminDb`, user id from the session, like 003's generation events).
  2. Refresh stale sources in parallel (R3), at most 25 s.
  3. Candidates (R5), review rounds (R6) within the remaining budget (each AI call 20 s timeout; a round starts only if 15 s remain).
  4. Store the kept jobs, delete the previous search's jobs, finish the row with counts and per-source status.
- **Leaving the page** (FR-012): the action keeps running on the server, as 003's generation does; `/jobs` shows "Search in progress" for a `running` search and refreshes until it finishes. A search left `running` for over 2 minutes is treated as failed.
- **Daily limit**: 5 per user per day; searches that fail because every source failed don't count.

## R8. Tailoring from a found job (FR-023 to FR-026)

- **Decision**: `tailorFoundJob(jobId)` Server Action: loads the found job with `withRls`, checks the description against 003's limits (200 to 15,000 characters, FR-025), then calls 003's `generateResumeFor` with the description and a `sourceJob` option (`{ foundJobId, company, title, url, source }`), and redirects to `/resumes/new`, which shows the latest unsaved resume as usual.
- **Changes to 003** (flagged in the PR): `generateResumeFor` accepts `sourceJob`; when present, the suggested company and title come from the job instead of the AI's reading; `tailored_resumes` gains nullable `source_job_url`, `source_job_title`, `source_job_company` and `source_name` (a snapshot, so the link survives the next search deleting the found job); the resume pages show "Made for: <title> at <company> · View original posting".
- **Alternatives rejected**: putting the description into the `tailor` draft and sending the user to paste-and-generate (an extra click, and the company and title suggestion would come from the AI); a foreign key from resumes to found jobs (found jobs are replaced on every search).

## R9. Testing without live sites (Constitution VI, IX)

- **Decision**:
  - **Fixtures**: one saved response per source in `tests/fixtures/jobs/<source>/*.json` with the real response shape but **fake** companies, people and text (Constitution V), plus broken cases (missing title, bad date, HTML with `<script>`, escaped HTML).
  - **Fake sources**: `JOB_SOURCES=fake` makes every adapter read its fixtures instead of the network, so the production build Playwright runs never touches a job board. It refuses to load when `VERCEL_ENV=production`, like the fake AI adapter. CI and Playwright set `JOB_SOURCES=fake` and `AI_PROVIDER=fake`.
  - **Fake AI for reviews**: `lib/ai/fake.ts` answers `job_review` requests deterministically: keep every candidate unless its text contains `FAKE_REVIEW: reject`, with `fit` from a `FAKE_FIT: n` line (default 6) and the first skill ref as the match. The existing `FAKE_SCENARIO: quota` line works inside a posting, so a fixture posting can make the AI "fail".
  - **Unit tests** for the fetch helper (robots rules, crawl delay, User-Agent, 4xx and 5xx robots) with a fake `fetch` and fake timers; each adapter against its fixtures; `html-to-text`; duplicates; candidates; the review checks.
- **Manual check**: `npm run check:job-sources` (never in CI) fetches each source once through the real helper and prints counts per source, to confirm the adapters still match the live feeds.

## R10. Screens (FR-001, FR-015, FR-019 to FR-021)

- **Decision**: following `design/screens.jsx` (MatchesScreen) with this feature's scope:
  - `/jobs` "Matching jobs": preferences form (location, include remote, remote only, role kinds), **Find jobs** button with the wheel loader and "Adapting to your profile · round 2 of 3" progress copy, last search time, failed-source notice, then the job cards: title, company · posted, location · role kind, `MatchScore` meter with the level in words, source, "Not reviewed by the AI" badge when applicable, and two buttons: **Read job description** (secondary) and **Tailor resume** (primary, wand-sparkles icon).
  - `/jobs/[id]`: the job's details, "Why it fits" (profile items) and "Not found in your profile" (gaps), the AI's one-line reason, the description as text, **View original posting** (opens the source in a new tab, `rel="noopener"` without `noreferrer` or `nofollow`, as Remote OK's terms ask), **Tailor resume**, and **Back to matching jobs**.
  - Back keeps the list position: the list is a server-rendered page, and the browser restores scroll on back; each card has an anchor id so a "Back" link can return to `/jobs#job-<id>`.
  - The design's All, Saved and Applied tabs and salary filters are out of scope (spec Assumptions).
  - New UI components: `MatchScore` (eight segments, `role="meter"` with `aria-valuenow` and the level in text, so color is not the only signal; FR-015) and `Tag` for the role-kind toggles.
