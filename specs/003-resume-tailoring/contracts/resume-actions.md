# Contract: Resume Server Actions

All actions live in `app/actions/resumes.ts` (`'use server'`) and follow 002's pattern: resolve the user from the session (never from the browser), parse input with Zod, read with `withRls`, return a result or `redirect()` outside any `try`/`catch`, and `refresh()` after a write. Writes to `tailored_resumes` and `generation_events` go through the named `adminDb` operations in `db/queries/` with the session's user ID (research §R7).

```ts
type ResumeResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; code: ResumeErrorCode; field?: string; max?: number; resetsAt?: string };

type ResumeErrorCode =
  | "REQUIRED" | "TOO_SHORT" | "TOO_LONG"   // job description, company, title
  | "PROFILE_INCOMPLETE"                     // setup not done, or no accomplishments (FR-002)
  | "DAILY_LIMIT"                            // with resetsAt (FR-005)
  | "AI_UNAVAILABLE"                         // unavailable, timed out or over quota: "try again later" (FR-032)
  | "AI_INCOMPLETE"                          // the answer was cut off or malformed: try again, or paste a shorter posting
  | "GENERATION_REJECTED"                    // nothing usable survived the checks (spec edge case)
  | "SAVED_LIMIT"                            // 100 saved (FR-031)
  | "OUT_OF_DATE"                            // download or save of an out-of-date resume
  | "NOT_FOUND"                              // missing or another user's id (FR-035)
  | "UNKNOWN";
```

`lib/resume/messages.ts` maps each code to one fixed message. Unavailable, timed out and over quota share one user message on purpose; a cut-off or malformed answer (`AI_INCOMPLETE`) has its own, because trying again with a shorter posting helps. The generation event keeps the exact outcome.

| Action | Input | Success | Failure codes |
|--------|-------|---------|---------------|
| `generateResume` | `jobDescription` (200–15,000 chars after trim) | Runs the pipeline (`lib/resume/generate.server.ts`), upserts the unsaved resume, deletes the `tailor` draft, returns the resume id | `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `PROFILE_INCOMPLETE`, `DAILY_LIMIT`, `AI_UNAVAILABLE`, `GENERATION_REJECTED`, `UNKNOWN` |
| `saveResume` | `id` (the unsaved resume), `company`, `jobTitle` (1–200 each) | Unsaved → saved; if it regenerates a saved resume, replaces that one's content instead (data-model lifecycle). `redirect('/resumes/<saved id>')` | `REQUIRED`, `TOO_LONG`, `SAVED_LIMIT` (never when replacing a regenerated resume), `OUT_OF_DATE`, `NOT_FOUND` |
| `renameResume` | `id`, `company`, `jobTitle` | Updates the two fields only (US4-4) | `REQUIRED`, `TOO_LONG`, `NOT_FOUND` |
| `regenerateResume` | `id` (a saved resume) | Runs the pipeline with the saved job description; stores the result as the unsaved resume with `regenerates_id = id` | as `generateResume`, plus `NOT_FOUND` |
| `discardRegeneration` | `id` (the unsaved resume) | Deletes it | `NOT_FOUND` |
| `deleteResume` | `id` | Deletes it (after the confirm dialog); `redirect('/resumes')` | `NOT_FOUND` |
| `saveDraft` (002, reused) | `formKey: "tailor"`, `{ jobDescription }` | Upserts the draft | as in 002 |

## Generation pipeline (`generate.server.ts`)

1. Load the profile with `withRls`; refuse with `PROFILE_INCOMPLETE` per FR-002.
2. In one transaction: advisory lock on the user, count today's events, refuse with `DAILY_LIMIT` (recording a non-counting event), else insert a `started` event.
3. Build the AI input (`ai-input.ts`) and call `generateJson` with the output schema (45 s timeout).
4. Parse, map short refs to UUIDs, run `verify`; if anything was rejected and the 60 s budget allows, ask once for replacements and verify again.
5. Assemble the resume (`assemble.ts`: section order, GPA, skills, courses), build the report (`report.ts`), render and trim to one page (`fit.ts`), compute fingerprints.
6. Store the unsaved resume; update the event with outcome, duration, counts and reason codes.

Any failure after step 2 updates the event with its outcome and stores no resume (FR-032).
