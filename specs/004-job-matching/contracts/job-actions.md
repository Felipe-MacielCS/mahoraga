# Contract: Server Actions

In `app/actions/jobs.ts`. Every action gets the user from `getUserSession()` (never from the form), validates its input with Zod, and returns `JobResult<T> = { ok: true; data: T } | { ok: false; code: JobErrorCode; ... }`, like 002 and 003. Messages for each code live in `lib/jobs/messages.ts`.

## `savePreferences(prev, formData)`

- Input: `location` (optional, trimmed, 2–100), `includeRemote` (checkbox), `remoteOnly` (checkbox), `roleKinds` (zero or more of `internship`, `part_time`, `full_time`, `contract`).
- Upserts the user's `job_preferences` row with `withRls`.
- Success: `{ ok: true, data: null }` and `refresh()`.
- Failure: `INVALID_PREFERENCES` with field errors.

## `findJobs(prev, formData)`

The search pipeline (research §R7). *Done with changes:* the preferences form and **Find jobs** are one form; when `formData` carries the preference fields, they are validated and saved first (`INVALID_PREFERENCES` with field errors stops the search), then the search reads the saved row. **Save preferences** posts the same form to `savePreferences`.

1. Load the profile (`loadProfileForResume`, 003). Not complete, or no skills, experience or projects: `PROFILE_INCOMPLETE`.
2. `startSearch(userId)`: under a per-user advisory lock, `SEARCH_RUNNING` if a `running` search is under 2 minutes old; `DAILY_LIMIT { resetsAt }` if 5 counted searches today (records a `daily_limit` row); otherwise inserts a `running` row.
3. Refresh stale sources (`refreshSources`, ≤ 25 s), read the cache, build candidates (`findCandidates`).
4. Review rounds (`reviewCandidates`): up to 3 rounds of 10 while fewer than 20 are kept and time remains.
5. Store found jobs, delete the user's older found jobs, finish the search row.
6. Every source failed and the cache has nothing usable: finish as `failed` (not counted), return `ALL_SOURCES_FAILED`; the previous search's jobs stay.
7. Success: `{ ok: true, data: { searchId, kept, status } }` and `refresh()`. Any unexpected error: the row is finished as `failed`, `UNKNOWN`.

Never logs posting text, profile content or AI answers: only codes, counts and durations.

## `tailorFoundJob(prev, formData)`

*Done with changes:* a form action for `useActionState`, with the job id in a hidden `jobId` field. Failures come back as `{ ok: false, job?: JobFailure, resume?: ResumeFailure }` so the button shows the right message.

1. `jobId` must be a UUID; the job is loaded with `withRls`. Missing or another user's: `NOT_FOUND`.
2. Description shorter than 200 characters (003 `TAILOR_LIMITS`): `DESCRIPTION_UNUSABLE { reason: "TOO_SHORT" }` (FR-025). Longer than 15,000: cut at a paragraph break with `cutAtParagraph` and used (changed 2026-11-16).
3. Calls `generateResumeFor(user, accessToken, job.description, { sourceJob: { title, company, url, source } })` (003). Its failures are passed through unchanged (`DAILY_LIMIT`, `AI_UNAVAILABLE`, `GENERATION_REJECTED`, `PROFILE_INCOMPLETE`, …).
4. Success: `redirect("/resumes/new")`, outside any try/catch.

## `discardJob(prev, formData)` *(added 2026-11-16, FR-030)*

Form action; `jobId` (UUID) in a hidden field. Loads the found job with `withRls` (`NOT_FOUND` otherwise), inserts a `discarded_jobs` row under RLS (a repeat is a no-op), `refresh()`. The job leaves the list at once because `latestSearch` leaves out discarded jobs.

## `restoreJob(prev, formData)` *(added 2026-11-16, FR-030)*

Form action; `discardedId` (UUID). Deletes the user's `discarded_jobs` row under RLS (`NOT_FOUND` when it isn't theirs), `refresh()`. The job can be listed again from the next search.

## Queries (`db/queries/jobs.ts`)

| Function | Access | Purpose |
|----------|--------|---------|
| `getPreferences(tx)` | `withRls` | the user's preferences or defaults |
| `upsertPreferences(tx, values)` | `withRls` | save preferences |
| `startSearch(userId)` | `adminDb` | limit check and `running` row (above) |
| `finishSearch(searchId, userId, details)` | `adminDb` | final status, counts, source status |
| `storeFoundJobs(userId, searchId, jobs)` | `adminDb` | insert kept jobs, delete older searches' jobs, one transaction |
| `latestSearch(tx)` | `withRls` | last search row and its found jobs, ranked |
| `getFoundJob(tx, id)` | `withRls` | one found job, only from the latest search |
| `searchesLeftToday(tx)` | `withRls` | for "Searches left today" |
| `hiddenJobs(tx)`, `isHidden(hidden, posting)` | `withRls` | saved resumes' job links and discarded jobs; `runSearch` drops them after de-duplication and before the AI review (FR-029 to FR-031); `latestSearch` leaves them out of the list |
| `discardFoundJob(tx, job)`, `listDiscarded(tx)`, `countDiscarded(tx)`, `restoreDiscarded(tx, id)` | `withRls` | the discarded list; the first two delete rows past 30 days first |

Source cache (`db/queries/job-postings.ts`, `adminDb` only): `sourceState`, `saveRobots`, `replacePostings(source, board, postings)`, `freshPostings(now, sources?, boards?)`. A search passes the boards its mode fetches (`activeBoards`), so postings from a board no longer configured, or left by tests in a shared database, are never read (fixed 2026-11-16).

Every `adminDb` function takes the user id from `getUserSession()` in the caller, never from input, and the T098-style check is repeated: `adminDb` appears only in named functions listed in this contract and in 001, 002 and 003's existing ones.
