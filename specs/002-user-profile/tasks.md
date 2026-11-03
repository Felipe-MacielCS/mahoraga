---

description: "Task list for User Profile (002-user-profile)"
---

# Tasks: User Profile

**Input**: Design documents from `specs/002-user-profile/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (routes.md, profile-actions.md, transcript-import.md), quickstart.md

**Tests**: REQUIRED (Constitution IX and plan.md). In every story phase the test tasks come first and must be run and **seen failing** before that story's implementation starts. All test data is fake: `.test` email addresses, invented names, and fixture transcripts (Constitution V).

**Organization**: Tasks are grouped by user story (spec.md: US1–US3 = P1, US4–US6 = P2, US7 = P3).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete tasks)
- **[Story]**: US1–US7 from spec.md
- Paths are relative to the repo root (`mahoraga/`)
- Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/` (AGENTS.md): `01-getting-started/07-mutating-data.md` (Server Actions, `refresh()`), `01-getting-started/15-route-handlers.md`, `02-guides/forms.md`, `02-guides/authentication-with-cache-components.md` (read the session only inside `<Suspense>`)
- After any change to db/schema.ts: `npm run db:generate`, then `npm run db:reset`. Never run `drizzle-kit migrate`
- All profile reads and writes go through `withRls`. Never use `adminDb` for profile data. The one exception is `markProfileSetupComplete` (T044)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: New dependency, fixtures, token-guard scope

- [X] T001 Install `unpdf@1.9.1` as an exact runtime dependency (`npm install unpdf@1.9.1 --save-exact`) in package.json (research.md §R11). Run `npm install-scripts ls` and confirm unpdf adds no blocked install script
- [X] T002 [P] Create tests/helpers/pdf.ts: `buildTextPdf(lines: string[][]): Uint8Array` writes a minimal valid PDF 1.4 (one page per inner array, Helvetica, one `Tj` per line, correct xref offsets), plus `buildImageOnlyPdf()` (a page with no text operators) and `buildCorruptPdf()` (`%PDF-1.4` header followed by garbage). Pure TypeScript, no dependencies, Node 24 type-stripping compatible (no enums or namespaces)
- [X] T003 Create tests/fixtures/transcripts/build.ts (run with `node tests/fixtures/transcripts/build.ts`) that uses T002 to write `columns.pdf`, `terms.pdf`, `image-only.pdf`, `corrupt.pdf`, plus `not-a-pdf.txt`. Commit both the generated files and the script. Content is fake: student "Avery Example", ID `000000000`, address "1 Test Street, Example City", date of birth "01/01/2000". **columns.pdf**: header block, then a `Fall 2025` heading, then rows `CS 1010  Intro to Programming  3.00  A`. It must include one row with a numeric grade `92` (grade not recognized) and one `In Progress` row with no grade. **terms.pdf**: `2026 Spring` style headings, then lists `MATH 2210 Calculus III B+ 4`. Each PDF has 20 or more courses in total, with `columns.expected.json` and `terms.expected.json` listing the exact expected `{ code, title, term, grade, credits }` rows — *Done with changes: the script is `build.mts` (run with `node tests/fixtures/transcripts/build.mts`), and tsconfig.json gains `allowImportingTsExtensions` (safe with `noEmit`) so it can import tests/helpers/pdf.ts. Both fixtures also print "P", "W" and "IP"; the parser maps them to Pass, Withdrawn and in progress. All courses in the fixtures have a course code.*
- [X] T004 [P] Extend the `screen` scope in tests/unit/token-guard.test.ts to `["app/**/*.tsx", "components/auth/**/*.tsx", "components/profile/**/*.tsx"]` and run `npm run test:unit` to confirm it still passes

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Feature 001 routing change (spec first), the nine tables with RLS, the session and action helpers, shared UI, drafts. **No user story work starts until this phase is done.**

### Feature 001 routing change: spec first (Principle VII, research.md §R6)

- [X] T005 Update specs/001-user-auth/spec.md: — *Done with changes: also updated the User Account entity, SC-004 and the Deep-link edge case, which described the old rule, and the two routing lines in specs/001-user-auth/contracts/auth-actions.md.*
  - FR-019: "send a user to the profile setup page after every sign-in until their profile setup is complete, including right after sign-up".
  - FR-020: "send a user to their dashboard after every sign-in once their profile setup is complete".
  - Edge case "First sign-in abandoned": a user who leaves setup unfinished returns to profile setup on their next sign-in (see specs/002-user-profile FR-012b).
  - The Assumption "First time means…": routing now follows setup completion, owned by feature 002.
- [X] T006 Update the "Note on `profile_setup_complete` vs. the spec" in specs/001-user-auth/data-model.md: routing now uses `profile_setup_complete`, which feature 002 sets through `markProfileSetupComplete`. `first_signed_in_at` is still recorded, but routing no longer depends on it
- [X] T007 Rewrite tests/unit/routing.test.ts **first** for `postSignInDestination(setupComplete: boolean)`: `false → "/setup"` (002 FR-012b, 001 FR-019), `true → "/dashboard"` (001 FR-020). Run it and see it fail
- [X] T008 Change `postSignInDestination` in lib/auth/routing.ts to take `setupComplete` and update its comment (T007 passes)
- [X] T009 Add `profileSetupComplete: users.profileSetupComplete` to `AuthFlags` and the `getAuthFlags` select in db/queries/users.ts
- [X] T010 Update every caller to route on setup completion: — *Done with changes: the three actions share one helper, `destinationAfterSignIn(userId, accessToken)` in app/actions/auth.ts. `setNewPassword` reads the token with `getSession()`.*
  - In app/actions/auth.ts (`signUp`, `signIn`, `setNewPassword`): after the session exists, keep `await claimFirstSignIn(id)`, then read `getAuthFlags(session.access_token)` and `redirect(postSignInDestination(flags?.profileSetupComplete ?? false))`.
  - Do the same in app/auth/callback/route.ts, using the flags already read for the takeover decision.
  - `signIn` gets the session from `signInWithPassword`'s `data.session`, and `signUp` from `data.session`.
- [X] T011 Update tests/e2e/global-setup.ts so the dedicated returning account also gets `profile_setup_complete = true` in the same `update public.users` statement (otherwise `signInAsTestUser` would land on `/setup`)

### Data layer (tests first)

- [X] T012 Write tests/integration/profile-rls.int.test.ts **first** (pattern: tests/integration/rls.int.test.ts). Set up two fake users A and B via `createPasswordUser`. For **each** of `profiles`, `experience_entries`, `education_entries`, `project_entries`, `accomplishments`, `skills`, `project_skills`, `transcript_courses` and `profile_drafts`, check that:
  - (a) `withRls(A)` select returns only A's rows;
  - (b) A can't update or delete B's rows (0 rows affected, B's row unchanged via `adminDb`);
  - (c) A can't insert a row with `user_id = B`;
  - (d) A can't insert a child row whose parent belongs to B, even with `user_id = A`: an accomplishment for B's experience, a course for B's education, a project_skills link to B's skill. This is the composite-FK refusal;
  - (e) the `anon` client sees no rows.

  Also check that `pg_tables.rowsecurity` is true for all nine tables. Run it and see it fail (no tables yet)
- [X] T013 Add the nine tables to db/schema.ts exactly as in data-model.md, using `pgPolicy` for `select`, `insert`, `update` and `delete`, each `to: authenticatedRole` with `using`/`withCheck` `sql\`${t.userId} = (select auth.uid())\`` and `.enableRLS()`. Owner column: `user_id uuid not null default auth.uid()` referencing `users.id` on delete cascade. Entry IDs: `uuid().primaryKey().defaultRandom()`. Quote every constraint from data-model.md as a `check()`:
  - `profiles`: `full_name` 1–200, `preferred_name` ≤ 200, `contact_email` ≤ 254, `phone ~ '^\+[1-9]\d{7,14}$'`, URLs ≤ 2048, `setup_step in ('contact','experience','education','projects','skills','transcript')`.
  - `experience_entries`: `end_month >= start_month`, `is_current = (end_month is null)`, `role_type` ≤ 50.
  - `education_entries`: `gpa >= 0 and gpa <= gpa_scale`, `gpa_scale in (4.0, 4.3, 5.0, 10.0)`, `(gpa is null) = (gpa_scale is null)`.
  - `accomplishments`: `num_nonnulls(experience_id, project_id) = 1`, `text` 1–500.
  - `skills`: `unique (user_id, name_key)`.
  - `transcript_courses`: `grade in ('A+','A','A-','B+','B','B-','C+','C','C-','D+','D','D-','F','Pass','Fail','Withdrawn')`, `credits` 0–99.99.
  - `profile_drafts`: `pg_column_size(data) <= 32768`.
  - **Every table**: `day = 1` checks on month columns, plus `unique (id, user_id)` on every parent table, with composite foreign keys `(parent_id, user_id)` and `onDelete: "cascade"` on `accomplishments`, `project_skills` and `transcript_courses`.
- [X] T014 Run `npm run db:generate` and review the SQL in supabase/migrations. If Drizzle can't express the **deferrable** `unique (user_id, position)` on `project_entries` and `skills`, add it with `npx drizzle-kit generate --custom --name profile_deferrable_positions` (as 001 did for its trigger). Then run `npm run db:reset` and confirm in Studio (http://127.0.0.1:54323) that every table shows RLS enabled with four policies. T012 passes — *Done with changes: migrations are named `profile_tables` (generated) and `profile_deferrable_positions` (custom: deferrable unique `(user_id, position)` on project_entries and skills). Verified 4 policies on each of the 9 tables.*

### Session and action helpers

- [X] T015 Add `getUserSession(): Promise<{ user: CurrentUser; accessToken: string }>` to lib/auth/session.ts: `getUser()` (redirect to `/` if missing), then `getSession()` for the token, as `hasOpenResetWindow` does. Never accept a user ID from the browser
- [X] T016 [P] Create lib/profile/messages.ts with the `ProfileErrorCode` union and one fixed, field-naming message per code (contracts/profile-actions.md), and `lib/profile/result.ts` with `ProfileResult<T>` and helpers `ok(data?)`, `fail(code, field?)`, `fromZodError(error)` (first issue's message as the code and its joined path as `field`; for `TOO_LONG`, also copy the issue's `maximum` into `max`; mirror `firstIssue` in app/actions/auth.ts). The `TOO_LONG` message includes the limit, for example "Title can be at most 200 characters." Add tests/unit/profile-result.test.ts checking that a 201-character title gives `{ code: "TOO_LONG", field: "title", max: 200 }` — *Done with changes: `profileMessage(code, { label, max })` takes the field label so each message names the field; tests in tests/unit/profile-result.test.ts.*
- [X] T017 [P] Create lib/profile/text.ts with Zod building blocks used by every schema: — *Done with changes: months are returned as the string `YYYY-MM-01` (the date columns use Drizzle's string mode, which avoids time-zone shifts), not a `Date`.*
  - `requiredText(max)`: trim, a value of spaces only fails as `REQUIRED`, over `max` fails as `TOO_LONG`.
  - `optionalText(max)`: empty or spaces only becomes `null`.
  - `monthField`: `YYYY-MM` becomes the first-of-month `Date`, otherwise `INVALID_MONTH`.
  - `optionalMonth`.

  Write tests/unit/profile-text.test.ts first (spaces only, trimming, limits, months `2025-13` and `2025-1` rejected)

### Shared UI (Principle XI, tokens only)

- [X] T018 [P] Create components/ui/TextArea.tsx mirroring TextField: label, `error`/`hint`, `aria-invalid`, `aria-describedby`, the same border, focus and disabled classes, and `rows` default 3
- [X] T019 [P] Create components/ui/Select.tsx: a native `<select>` with the TextField label and error pattern, and `options: { value, label }[]`
- [X] T020 [P] Create components/ui/Checkbox.tsx: a native checkbox with a visible label, a focus ring `focus-visible:shadow-focus`, and `accent-brand`
- [X] T021 [P] Create components/ui/Stepper.tsx: an ordered list of the six steps (`Contact`, `Experience`, `Education`, `Projects`, `Skills`, `Transcript`). Mark the current one with `aria-current="step"`, show completed ones as links, and give skipped ones a "Skipped" tag. Small text, the gold highlight used only on the marker, never on text
- [X] T022 Add a "Profile" link (`next/link` to `/profile`, `text-label text-fg-1`) before the email in components/auth/TopNav.tsx (FR-013)

### Drafts (used by every form; research.md §R3)

- [X] T023 Write tests/integration/drafts.int.test.ts **first**: — *Done with changes: the tests call the query functions in db/queries/drafts.ts inside `withRls`, since a Server Action can't run outside a request.*
  - `saveDraft` upserts by `(user_id, form_key)`.
  - Invalid values are stored as drafts (no required fields).
  - A `form_key` naming another user's entry ID is refused (`NOT_FOUND`).
  - Data over 32 KB is refused (`TOO_LONG`).
  - `discardDraft` deletes the draft.

  Run it and see it fail
- [X] T024 Create db/queries/drafts.ts (`getDraft(tx, formKey)`, `saveDraft(tx, formKey, data)` upsert, `discardDraft(tx, formKey)`, `deleteDraftsForEntry(tx, kind, id)`) and the lenient `draftSchema` in lib/profile/schemas.ts: a flat record of `string ≤ 2000 | boolean | string[]`, with keys limited to `/^[a-zA-Z0-9_.]{1,64}$/`. `formKey` must match `contact` or `^(experience|education|project|course):(new|<uuid>)$`; for a uuid, check that the entry exists for the user — *Done with changes: added db/queries/entry-tables.ts (the table behind each entry kind). The app caps a draft at 30 KB of JSON so it always fits the table's 32 KB jsonb limit.*
- [X] T025 Create app/actions/profile.ts (`'use server'`) with `saveDraft(formKey, values)` and `discardDraft(formKey)` using `getUserSession` + `withRls`. Neither one calls `refresh()` (T023 passes)
- [X] T026 Create components/profile/useDraft.ts (client hook): — *Done with changes: adds `settle()`: forms call it before saving the real entry, so a late auto-save can't recreate a draft the save just deleted. The save loop lives in a ref (React's hook lint rule).*
  - `useDraft(formKey, initialValues)` returns `{ values, setField, status, discard }`.
  - Debounce 1.5 s. At most one save in flight, with the newest values queued.
  - `status` is one of `idle | saving | saved | error`. On error, retry with backoff (2, 4, 8 seconds, then every 15 seconds) and also on the `online` event.
  - Register `beforeunload` only while `status` is `saving` or `error` or there's an unsent change (FR-016).
- [X] T027 [P] Create components/profile/DraftStatus.tsx (`role="status"`, `text-small text-fg-2`: "Saving…", "Saved", "Not saved, retrying"; no spinner, research.md §R10)

**Checkpoint**: Routing follows setup completion, all 001 unit and integration suites pass, the nine tables exist with RLS, and drafts save. User stories can start.

---

## Phase 3: User Story 1 - Enter contact details (Priority: P1) 🎯 MVP

**Goal**: A new user lands on `/setup/contact`, sees the email pre-filled, saves at least a full name, and moves on to Experience.

**Independent Test**: Sign up with a fresh account, fill in only the full name, save, reload, and confirm the name is still there and the contact email shows the sign-in email.

### Tests for User Story 1 (write first, see them fail)

- [X] T028 [P] [US1] Write tests/unit/profile-contact.test.ts for `contactSchema`:
  - `fullName` required 1–200; `preferredName` optional ≤ 200.
  - `contactEmail` required, trimmed and lowercased, `INVALID_EMAIL` when malformed.
  - `phone` (`(555) 123-4567` → `+15551234567`; `1-555-123-4567` → `+15551234567`; `+44 20 7946 0958` → `+442079460958`; `12345` and `+0123456789` → `INVALID_PHONE`).
  - `linkedinUrl` (`linkedin.com/in/example` → `https://linkedin.com/in/example`; `www.linkedin.com/in/x` accepted; `github.com/x` → `NOT_LINKEDIN`).
  - `githubUrl` (`github.com/example` ok, `gitlab.com/x` → `NOT_GITHUB`).
  - `websiteUrl` (`example.dev` → `https://example.dev`; `ftp://x` and `not a url` → `INVALID_URL`).
  - Optional fields left empty become `null`.
  - `resumeName({ fullName, preferredName })` (FR-007).
- [X] T029 [P] [US1] Write tests/e2e/profile-contact.spec.ts with fresh fake accounts (`uniqueEmail` and sign-up through the UI): — *Done with changes: adds a 7th test, "typing survives a save that never completes", which blocks the save request and checks the form says so and keeps the typing. Shared sign-up and sign-in helpers are in tests/e2e/profile-fixtures.ts (Felipe's fixtures.ts is unchanged). Buttons are matched with `exact: true`, because the dev server's Next.js tools button also contains "Next".*
  - US1-1: after sign-up the URL is `/setup/contact`, Contact email holds the sign-up address, and every other field is empty.
  - US1-2: full name only, then Next, lands on `/setup/experience`; going back to `/setup/contact` shows the name.
  - US1-3: empty name and a bad email each show their field error, and nothing is saved.
  - US1-4: `github.com/x` in LinkedIn shows a LinkedIn field error.
  - US1-5: a preferred name shows "Shown on resumes as <preferred>".
  - US1-6: change the contact email and save; then sign out and sign in again with the **original** sign-in email.

### Implementation for User Story 1

- [X] T030 [P] [US1] Create lib/profile/phone.ts (`normalizePhone(raw): string | null` per research.md §R7: strip spaces, `-`, `.`, `(`, `)`; 10 digits → `+1` + digits; 11 digits starting with 1 → `+` + digits; leading `+` with 8–15 digits and a first digit 1–9 → kept; anything else → null) and `formatPhone(e164)` for display
- [X] T031 [P] [US1] Create lib/profile/urls.ts (`normalizeUrl(raw)`: add `https://` when there's no scheme, allow only `http`/`https`, `≤ 2048`; `isLinkedInHost(host)` is `linkedin.com` or ends with `.linkedin.com`; `isGitHubHost(host)` is `github.com` or `www.github.com`)
- [X] T032 [US1] Add `contactSchema` and `resumeName` to lib/profile/schemas.ts, using T017, T030 and T031 and reusing `normalizeEmail` from lib/auth/schemas.ts (T028 passes)
- [X] T033 [US1] Create db/queries/profile.ts: `getProfile(tx)` (row or null) and `saveContact(tx, values, { inSetup })` (upsert on `user_id`, set `updated_at`, delete the `contact` draft; when `inSetup` and `setup_step = 'contact'`, set `setup_step = 'experience'`)
- [X] T034 [US1] Add the `saveContact` action to app/actions/profile.ts: parse with `contactSchema` (return `fromZodError` on failure), call `withRls` → `saveContact`, then `refresh()`; when `inSetup`, `redirect('/setup/experience')` outside try/catch — *Done with changes: the action reads the session before parsing the form, so a signed-out request learns nothing.*
- [X] T035 [US1] Create components/profile/ContactForm.tsx (client): — *Done with changes: on submit, `useDraft.settle()` saves any pending typing as a draft *first*, so it survives a save that never completes; a network failure shows the UNKNOWN message instead of breaking the form. Adds `resume()` to keep auto-saving after a refused save.*
  - Fields in this order: Full name, Preferred name (hint "Shown on resumes instead of your full name"), Contact email (hint "Shown on resumes. Your sign-in email doesn't change"), Phone, LinkedIn, GitHub, Portfolio or website. Use `TextField` with `type="email"`/`tel"`/`url"`, `autoComplete` and `noValidate`.
  - `useActionState(saveContact)`, with field errors from `messages.ts`.
  - `useDraft('contact', initial)` and `DraftStatus`.
  - Submit label "Next" in setup, "Save" on the profile page.
  - When a preferred name is set, show "Shown on resumes as <name>".
- [X] T036 [US1] Replace the placeholder in app/(app)/setup/page.tsx with a redirect to `/setup/contact` (US2 later makes it the step reached). Create app/(app)/setup/[step]/page.tsx: — *Done with changes: the step page reads the session inside its own `<Suspense>` (Next 16 instant-navigation validation), and app/(app)/setup/page.tsx sets `export const instant = false` because it only redirects. The page keeps the h1 "Set up your profile", with the step name as h2.*
  - Validate `step` against the six names, otherwise `notFound()`.
  - Render `Stepper` and, for `contact`, `ContactForm`, with initial values from the draft, else the profile row, else `{ contactEmail: user.email }` (FR-003).
  - Other steps show their heading with a Next link for now.
  - Read data inside the `(app)` layout's Suspense, using `getUserSession`.
- [X] T037 [US1] Update feature 001 e2e tests whose new-user expectations were `toHaveURL("/setup")` (tests/e2e/signup.spec.ts, and any in reset.spec.ts or google.spec.ts) to expect `/setup/contact`. Run `npm run test:e2e` and confirm that T029 and every 001 suite pass — *Done with changes: only tests/e2e/signup.spec.ts needed the new URL (2 lines). The other 001 suites that visit `/setup` follow the redirect and still pass. 36/36 e2e tests pass.*

**Checkpoint**: The contact step works end to end. This is the MVP slice.

---

## Phase 4: User Story 2 - Guided setup, resume where you left off, editing later (Priority: P1)

**Goal**: The steps can be skipped, progress is remembered across sign-ins, finishing goes to the dashboard, `/profile` shows everything, and drafts restore after closing the tab.

**Independent Test**: Complete the contact step, skip every other step, and confirm arrival on the dashboard. Then open Profile from the top bar and confirm the contact details are shown and can be changed.

### Tests for User Story 2 (write first, see them fail)

- [X] T038 [P] [US2] Write tests/unit/setup-steps.test.ts for lib/profile/setup-steps.ts:
  - `STEPS` order.
  - `nextStep(step)` (transcript → null).
  - `advance({ setupStep, skippedSteps }, from, skipped)`: moves forward only, never back; Skip adds `from` to `skippedSteps`; Next removes it; `contact` can't be skipped.
  - `canVisit(step, setupStep)`: earlier or current steps are allowed, later ones are not.
- [X] T039 [P] [US2] Write tests/integration/setup-progress.int.test.ts: — *Done with changes: the tests call `advanceSetupProgress(tx, from, skipped)` in db/queries/profile.ts (the action is a thin wrapper over it plus `markProfileSetupComplete`), since a Server Action can't run outside a request.*
  - `advanceSetup` through all steps sets `profiles.setup_step` and `skipped_steps` as expected.
  - Finishing sets `users.profile_setup_complete = true` through `markProfileSetupComplete`, and `getAuthFlags` then returns `profileSetupComplete: true`.
  - A user can't set `profile_setup_complete` through the `users` table with their own client (no update policy).
  - `advanceSetup` without a profile row returns `NOT_FOUND`.
- [X] T040 [P] [US2] Write tests/e2e/profile-setup.spec.ts: — *Done with changes: adds tests for Back/Next clearing "Skipped", and for a field error on /profile. Locators on /profile are scoped to the Contact section, because Next 16 keeps the earlier /setup/contact page (hidden) in the DOM after a client-side link.*
  - US2-1: contact, then Skip ×5, lands on `/dashboard`.
  - US2-3: contact, Next, Skip Experience, sign out, sign in → `/setup/education`, with the contact step showing the saved name and the Stepper showing Experience as "Skipped".
  - US2-4: after finishing, sign out and in → `/dashboard`.
  - Visiting `/setup/skills` while on `education` redirects to `/setup/education`.
  - The dashboard shows "Finish setting up your profile" with a link while setup is incomplete, and not after.
  - The TopNav "Profile" link opens `/profile` with the saved contact details (US2-5/FR-013), and editing a field and saving shows it after reload (US2-6).
- [X] T041 [P] [US2] Write tests/e2e/profile-drafts.spec.ts: — *Done with changes: the beforeunload check reloads the page (a client-side link never fires beforeunload), dismisses the dialog and confirms the typing is still there.*
  - US2-7: type in Full name and wait for "Saved".
  - US2-8: close the page and open a new page in the same context: `/setup/contact` shows the typed text, including an invalid phone value.
  - US2-9: with the network offline (`context.setOffline(true)`), type, then navigate away: a `beforeunload` dialog appears; going back online, the status ends as "Saved".
  - "Discard changes" on an edited saved entry restores the saved value.

### Implementation for User Story 2

- [X] T042 [P] [US2] Create lib/profile/setup-steps.ts (`STEPS`, `StepName`, `nextStep`, `advance`, `canVisit`, `stepLabel`) (T038 passes) — *Done with changes: also `previousStep` and `isStep`. `STEPS` is `SETUP_STEPS` from db/schema.ts, so there is one list. `advance` throws for Skip on contact and for a step not reached; callers return NOT_FOUND first.*
- [X] T043 [US2] Add `setSetupProgress(tx, { setupStep, skippedSteps })` to db/queries/profile.ts — *Done with changes: plus `advanceSetupProgress(tx, from, skipped)`, which reads the profile, checks the step and applies `advance` in one transaction.*
- [X] T044 [US2] Add `markProfileSetupComplete(userId)` to db/queries/users.ts (`adminDb.update(users).set({ profileSetupComplete: true }).where(eq(users.id, userId))`), with a comment that `userId` must come from `getUserSession()` (data-model.md, Server operations)
- [X] T045 [US2] Add the `advanceSetup(from, skipped)` action to app/actions/profile.ts per contracts/profile-actions.md: — *Done with changes: the action is bound as `advanceSetup.bind(null, step, skipped)` and used with `useActionState`, so a failure (NOT_FOUND, UNKNOWN) shows under the footer.*
  - Read the profile (`NOT_FOUND` if missing), apply `advance`, and save.
  - From `transcript`: `markProfileSetupComplete(user.id)` then `redirect('/dashboard')`; otherwise `redirect('/setup/<next>')` (T039 passes).
- [X] T046 [US2] Make app/(app)/setup/page.tsx redirect to `/dashboard` if `profileSetupComplete`, otherwise to `/setup/<profiles.setup_step ?? 'contact'>`. In app/(app)/setup/[step]/page.tsx, redirect to the reached step when `!canVisit`, pass `skippedSteps` to `Stepper`, and render a step footer (`components/profile/StepFooter.tsx`) with Back (link), Skip (`advanceSetup(step, true)`, hidden on contact) and Next/Finish (`advanceSetup(step, false)`), each in its own `<form>` (001 lesson: one submit per form) — *Done with changes: StepFooter is a client component. Steps not built yet show "Nothing added yet." above the footer. The contact helpers moved to components/profile/contact-values.ts for reuse on /profile.*
- [X] T047 [US2] Create app/(app)/profile/page.tsx: one section per area, in setup order. Each section has a heading, an empty state ("Nothing added yet") and an "Add" link. The Contact section shows the saved values with an Edit control that opens ContactForm in place (`inSetup: false`). Later stories fill in the other sections — *Done with changes: the Contact section is components/profile/ContactSection.tsx; it opens in edit mode when a contact draft exists. Cancel closes the form and keeps the draft. Skills has no Add link yet (US6 adds a field in the section). Add links for the other kinds point at `/profile/<kind>/new`, built in US3 to US7.*
- [X] T048 [US2] Add the setup reminder to app/(app)/dashboard/page.tsx: when `profileSetupComplete` is false, show a `FormMessage tone="info"` style card "Finish setting up your profile" linking to `/setup` (spec edge case) — *Done with changes: a `surface-1` panel with a "Continue setup" link to `/setup` (no border: screens may only use design tokens).*
- [X] T049 [US2] Add "Discard changes" to useDraft-backed forms: a ghost Button that calls `discard()` (the `discardDraft` action) and resets the values to the saved entry. Show it only when the draft differs from the saved values (spec edge case "Draft and saved entry differ") — *Done with changes: only ContactForm uses useDraft so far; "Discard changes" now shows whenever the draft differs, in setup too.*
- [X] T050 [US2] Run T040 and T041, plus all 001 e2e suites, and confirm they pass — *Done with changes: tests/e2e/redirects.spec.ts (001) US3-2 now visits `/setup/contact`, because its test account has finished setup and `/setup` goes to the dashboard. 47/47 e2e pass.*

**Checkpoint**: US1 + US2 make a complete, resumable setup flow with an editable profile.

---

## Phase 5: User Story 3 - Add work experience (Priority: P1)

**Goal**: Add, edit and delete experience entries with accomplishments. IDs never change, and entries are sorted current-first.

**Independent Test**: Add two experience entries, edit one, delete the other, reload, and confirm only the edited entry remains with its changes.

### Tests for User Story 3 (write first, see them fail)

- [X] T051 [P] [US3] Write tests/unit/profile-experience.test.ts for `experienceSchema`:
  - `title`/`organization` required 1–200.
  - `roleType` optional ≤ 50, stored as typed and trimmed.
  - `startMonth` required.
  - `isCurrent: true` with an `endMonth` → the end month is ignored and stored as null.
  - `isCurrent: false` without an `endMonth` → `REQUIRED` on `endMonth`.
  - `endMonth < startMonth` → `END_BEFORE_START`.
  - At least one non-empty accomplishment, otherwise `ACCOMPLISHMENT_REQUIRED`; each accomplishment 1–500, at most 30.
- [X] T052 [P] [US3] Write tests/integration/entries.int.test.ts (experience part): — *Done with changes: the file also holds the education part (T063).*
  - Create an entry with 3 accomplishments, then edit the title, change the 2nd accomplishment, remove the 3rd and add a 4th. The entry ID and the 1st and 2nd accomplishment IDs are unchanged, the 3rd row is gone, and the 4th has a new ID (FR-020–FR-022, SC-003).
  - Order: current first, then most recent `end_month`.
  - Deleting cascades to accomplishments and deletes the entry's draft.
  - The 51st entry → `LIMIT_REACHED`.
  - Saving with another user's entry ID → `NOT_FOUND`.
  - Two tabs, last save wins: two `saveExperience` calls with the same `id` and different titles leave exactly 1 row, with the second call's title and the same ID (spec edge case "Two tabs editing the same entry").
- [X] T053 [P] [US3] Write tests/e2e/profile-experience.spec.ts: — *Done with changes: adds a test that a new entry from `/profile/experience/new` moves to its own URL.*
  - US3-1: add an entry with one accomplishment in `/setup/experience`; it's listed.
  - US3-2: "Current role" hides the end date and the entry shows "Present".
  - US3-3: end before start shows a field error.
  - US3-4: two entries listed current-first.
  - US3-5: edit from `/profile`; the URL `/profile/experience/<id>` keeps the same ID after saving.
  - US3-6: delete asks for confirmation; Cancel keeps the entry, Confirm removes it.
  - Visiting `/profile/experience/<random uuid>` shows not found.

### Implementation for User Story 3

- [X] T054 [US3] Add `experienceSchema` and `accomplishmentsSchema` (`{ id?: uuid, text }[]`) to lib/profile/schemas.ts (T051 passes) — *Done with changes: blank accomplishment rows are dropped, so emptying a saved bullet removes it; more than 30 is `LIMIT_REACHED`. The grade, GPA-scale and step lists moved to lib/profile/constants.ts (db/schema.ts re-exports them, no migration change) so client forms can use them.*
- [X] T055 [US3] Create db/queries/entries.ts with: — *Done with changes: every check (entry exists, accomplishment IDs belong to it, limit) runs before any write.*
  - `listExperience(tx)`, ordered `is_current desc, end_month desc nulls first, start_month desc`, with accomplishments ordered by `position`.
  - `getExperience(tx, id)`.
  - `saveExperience(tx, input)`: insert or update by ID; for accomplishments, update the ones with an ID (each must belong to this entry, otherwise `NOT_FOUND`), insert the ones without, delete the omitted ones, and set `position` from array order. Never delete and reinsert (research.md §R2).
  - `deleteEntry(tx, kind, id)` and a `countEntries(tx, kind)` limit check.
  - All in the caller's `withRls` transaction.
- [X] T056 [US3] Add the `saveExperience` and `deleteEntry` actions to app/actions/profile.ts (draft key `experience:new` or `experience:<id>` deleted on save; `refresh()`). Return the saved ID so a new entry's form can switch to `/profile/experience/<id>` (T052 passes) — *Done with changes: all writes share one helper that runs the query in `withRls`, rolls the transaction back when a query refuses, and calls `refresh()` on success.*
- [X] T057 [P] [US3] Create components/profile/AccomplishmentsField.tsx:
  - A list of `TextArea` rows, each carrying a hidden `id`.
  - "Add accomplishment" (Button secondary sm) and a "Remove" IconButton per row.
  - New rows get focus.
  - Field errors are indexed (`accomplishments.<i>.text`).
- [X] T058 [P] [US3] Create components/profile/DeleteConfirm.tsx: an inline confirm panel ("Delete <name>? This can't be undone." plus an optional extra line, with buttons Cancel (secondary) and Delete (danger)). Focus moves to Cancel when it opens, and Escape cancels
- [X] T059 [US3] Create components/profile/ExperienceForm.tsx (client): — *Done with changes: the four entry forms share useEntryForm (draft plus action) and EntryFormFrame (Save, Discard, status). A setup step's new-entry form clears after each save.*
  - Fields: Title, Organization, "Kind of role" (optional, hint "For example Internship or Volunteer"), Start month and End month (`type="month"`), the "I currently work here" Checkbox (hides End month), and AccomplishmentsField.
  - `useDraft('experience:new' | 'experience:<id>')`, DraftStatus and Discard.
  - Submit "Save".
- [X] T060 [US3] Create components/profile/EntryList.tsx, a generic list of entry cards: a title line, a secondary line (organization · "Mar 2024 – Present"), accomplishment bullets, Edit (link) and Delete (DeleteConfirm). Optional reorder slot (used in US5 and US6)
- [X] T061 [US3] Wire experience into `/setup/experience` (list, then an inline ExperienceForm for a new entry, then StepFooter) and into the `/profile` Experience section. Create app/(app)/profile/[kind]/[id]/page.tsx for `kind = experience` (`id` = `new` or a uuid; unknown or foreign ID → `notFound()`, FR-025). Run T053

**Checkpoint**: The P1 stories (US1–US3) are done. The profile can produce a resume header plus experience.

---

## Phase 6: User Story 4 - Add education (Priority: P2)

**Goal**: Schools with degree, dates or expected graduation, an optional GPA with its scale, and honors. Sorted in-progress first.

**Independent Test**: Add one education entry with a graduation date in the future, reload, and confirm it's shown as in progress ("Expected May 2027").

### Tests for User Story 4 (write first, see them fail)

- [X] T062 [P] [US4] Write tests/unit/profile-education.test.ts for `educationSchema`:
  - `school`/`credential` required 1–200; `fieldOfStudy`/`honors` ≤ 200.
  - Months optional, `END_BEFORE_START`.
  - `gpa` without `gpaScale` → `GPA_SCALE_REQUIRED`.
  - `gpa` 4.5 on 4.0 → `INVALID_GPA`; 3.857 → `INVALID_GPA` (more than 2 decimals); 9.2 on 10.0 is ok.
  - `gpaScale` must be one of 4.0, 4.3, 5.0, 10.0.
- [X] T063 [P] [US4] Extend tests/integration/entries.int.test.ts with education:
  - Order: in progress (no `end_month`, or one after the current month) first, then `end_month desc`.
  - `entryDeletionImpact('education', id)` returns the course count.
  - Deleting cascades to `transcript_courses`.
  - The GPA is stored exactly as entered.
- [X] T064 [P] [US4] Write tests/e2e/profile-education.spec.ts: — *Done with changes: the school's courses are added through the UI (`/profile/course/new`) rather than seeded with adminDb.*
  - US4-1: add a school and credential.
  - US4-2: a future graduation shows "Expected".
  - US4-3: ordering.
  - US4-4: a GPA over the scale shows a field error.
  - US4-5: edit keeps the ID; deleting a school with courses (seeded via `adminDb`) warns "Its N courses will also be deleted".

### Implementation for User Story 4

- [X] T065 [US4] Add `educationSchema` to lib/profile/schemas.ts (GPA as a decimal string → number, at most 2 decimal places, ≤ scale) (T062 passes) — *Done with changes: a scale chosen without a GPA is dropped, so the two are stored together or not at all.*
- [X] T066 [US4] Add `listEducation` (in-progress-first order from data-model.md), `getEducation`, `saveEducation` and the education branch of `entryDeletionImpact` to db/queries/entries.ts, and the `saveEducation` and `entryDeletionImpact` actions to app/actions/profile.ts (T063 passes)
- [X] T067 [US4] Create components/profile/EducationForm.tsx: School, Degree or credential, Field of study, Start month, Graduation month (hint "Use a future month for expected graduation"), GPA plus a Select for the scale (shown together; the scale is required once a GPA is typed), and Honors. Wire up useDraft, DraftStatus and Discard
- [X] T068 [US4] Wire education into `/setup/education`, the `/profile` Education section (EntryList secondary line "B.S. Computer Science · Expected May 2027 · GPA 3.80/4.0") and `/profile/education/[id]`. DeleteConfirm gets its extra line from `entryDeletionImpact` (FR-015). Run T064 — *Done with changes: the delete warning comes from course counts loaded with the page (the same numbers `entryDeletionImpact` returns), so the panel opens without a round trip.*

---

## Phase 7: User Story 5 - Add projects (Priority: P2)

**Goal**: Projects with accomplishments, an optional link, and linked skills. User-ordered, with keyboard reordering.

**Independent Test**: Add a project with a link and two accomplishments, reload, and confirm it's listed with its link.

### Tests for User Story 5 (write first, see them fail)

- [X] T069 [P] [US5] Write tests/unit/skill-key.test.ts: `skillKey("  React  JS ")` → `"react js"`, `skillKey("REACT")` equals `skillKey("react")`, and empty after trimming → `REQUIRED`. Write tests/unit/profile-project.test.ts for `projectSchema`: — *Done with changes: `skillKey("   ")` throws `REQUIRED`.*
  - `name` 1–200, `role` ≤ 200, optional months with `END_BEFORE_START`.
  - `url` normalized, `INVALID_URL`.
  - At least one accomplishment.
  - `skills` an array of up to 50 names, each 1–100.
- [X] T070 [P] [US5] Write tests/integration/skills.int.test.ts (project part): — *Done with changes: the file also holds the US6 part (T079).*
  - `saveProject` with skills `["React", " react ", "Python"]` creates 2 skills (a new skill goes at the end of the skills order) and 2 links.
  - Saving a second project with `"REACT"` reuses the existing skill.
  - Removing a skill name from a project removes only the link.
  - `moveEntry('project', id, 'up')` swaps positions in one transaction; moving the first item up is a no-op.
  - `reorder('project', ids)` rewrites positions 0..n-1 and rejects a set that differs from the user's projects (`NOT_FOUND`).
  - Project IDs are unchanged after reordering.
- [X] T071 [P] [US5] Write tests/e2e/profile-projects.spec.ts:
  - US5-1: add a project.
  - US5-2: an invalid link shows a field error.
  - US5-3: edit and delete.
  - US5-4: pick an existing skill from the suggestions.
  - US5-5: a new skill typed on a project appears in the Skills section of `/profile`.
  - US5-6: with the keyboard only (Tab to "Move <name> down", press Enter) the order changes and holds after reload.

### Implementation for User Story 5

- [X] T072 [P] [US5] Create lib/profile/skill-key.ts (`skillKey(name)`: trim, lowercase, collapse inner whitespace) and add `projectSchema` to lib/profile/schemas.ts (T069 passes)
- [X] T073 [US5] Create db/queries/skills.ts with:
  - `listSkills(tx)`, ordered by `position`.
  - `resolveSkills(tx, names)`: for each distinct `skillKey`, `insert … on conflict (user_id, name_key) do nothing`, with `position = max + 1`, then select the IDs, all in one transaction (research.md §R9).

  Then add `listProjects` (by `position`, with accomplishments and linked skill names), `getProject` and `saveProject` (new projects get position `max + 1`; replace the `project_skills` links with the resolved set; accomplishments as in T055) to db/queries/entries.ts
- [X] T074 [US5] Add `moveEntry(tx, kind, id, direction)` and `reorder(tx, kind, orderedIds)` to db/queries/entries.ts for `kind` `project` or `skill`. They rely on the deferrable `unique (user_id, position)` from T014, so swaps don't conflict inside the transaction. Add the `saveProject`, `moveEntry` and `reorder` actions to app/actions/profile.ts (T070 passes)
- [X] T075 [P] [US5] Create components/profile/ReorderButtons.tsx: two `IconButton`s ("Move <name> up" and "Move <name> down", lucide `ArrowUp`/`ArrowDown`, disabled at the ends), each in its own form calling `moveEntry`. Focus stays on the moved item's button after `refresh()`. Also add native `draggable` rows with `onDrop` → `reorder` in EntryList's reorder slot (research.md §R8) — *Done with changes: the buttons call `moveEntry` directly (no form) and return focus after the refresh.*
- [X] T076 [P] [US5] Create components/profile/SkillPicker.tsx: a text input with a `<datalist>` of the user's skill names. Enter or "Add" adds a chip; each chip has a Remove IconButton. Hidden inputs `skills[]` carry the names, and the server resolves them (no client-side creation)
- [X] T077 [US5] Create components/profile/ProjectForm.tsx: Name, Role, Start and End month, Link, SkillPicker and AccomplishmentsField, with useDraft (`project:*`), DraftStatus and Discard
- [X] T078 [US5] Wire projects into `/setup/projects`, the `/profile` Projects section (EntryList with ReorderButtons; the secondary line shows the link and skill chips) and `/profile/project/[id]`. Run T071

---

## Phase 8: User Story 6 - List skills (Priority: P2)

**Goal**: Add, rename, categorize, reorder and remove skills, with no duplicates. Removing one warns which projects use it.

**Independent Test**: Add three skills, try to add one of them again with different capitalization, and confirm the duplicate is refused.

### Tests for User Story 6 (write first, see them fail)

- [X] T079 [P] [US6] Extend tests/integration/skills.int.test.ts:
  - `addSkill("Python")` after `"python "` → `DUPLICATE_SKILL`.
  - `updateSkill` renames, and projects linked to it show the new name.
  - Renaming to an existing skill's name → `DUPLICATE_SKILL`.
  - `skillDeletionImpact` lists linked projects by `{ id, name }`.
  - `deleteSkill` removes the skill and its links but not the projects.
  - The 201st skill → `LIMIT_REACHED`.
  - Reordering works for `skill`.
- [X] T080 [P] [US6] Write tests/e2e/profile-skills.spec.ts: — *Done with changes: adds a rename test.*
  - US6-1: add a skill with a category.
  - US6-2: a duplicate with different case shows "already listed".
  - US6-3: removing a skill used by a project names that project, and after confirming, the project no longer shows the chip.
  - US6-4: keyboard reordering holds after reload.

### Implementation for User Story 6

- [X] T081 [US6] Add `skillSchema` (`name` 1–100, `category` ≤ 50) to lib/profile/schemas.ts, and `addSkill`, `updateSkill`, `skillDeletionImpact`, `deleteSkill` and the 200 limit to db/queries/skills.ts (a unique violation on `name_key` maps to `DUPLICATE_SKILL`). Add the matching actions to app/actions/profile.ts (T079 passes) — *Done with changes: a duplicate is found by a lookup before the write; a unique violation from a race maps to `DUPLICATE_SKILL` too.*
- [X] T082 [US6] Create components/profile/SkillsEditor.tsx: — *Done with changes: Add and rename fields are controlled, so a refused name stays in the field (React clears uncontrolled fields after every form action).*
  - An inline "Add a skill" row (Name, Category, Add button; skills save immediately, so no draft is kept, research.md §R3).
  - A list grouped by nothing, in user order, with ReorderButtons, an inline rename/category edit, and Remove with DeleteConfirm whose extra line is "Used on: <project names>. It will be removed from them."
- [X] T083 [US6] Wire SkillsEditor into `/setup/skills` and the `/profile` Skills section. Run T080

---

## Phase 9: User Story 7 - Add a transcript (Priority: P3)

**Goal**: Courses per school, added by hand or from an uploaded PDF that is reviewed before anything is saved. Grades are optional (none means in progress).

**Independent Test**: For an existing education entry, upload a fake sample transcript, correct one pre-filled course, confirm, reload, and confirm the courses are listed with the correction. Then add one more course by hand.

### Tests for User Story 7 (write first, see them fail)

- [X] T084 [P] [US7] Write tests/unit/transcript-parse.test.ts:
  - Load `columns.pdf` and `terms.pdf` from tests/fixtures/transcripts, extract lines with the same `extractLines` helper the route uses (T088), run `parseTranscript`, and compare to `*.expected.json`. At least 90% of rows must match exactly (SC-009).
  - No returned field contains "Avery", "Example", `000000000`, "Test Street" or `01/01/2000` (FR-019e).
  - The numeric grade `92` → `grade: null, gradeUnrecognized: true`.
  - The "In Progress" row → `grade: null, gradeUnrecognized: false`.
  - Rows before any term heading → `term: null`.
- [X] T085 [P] [US7] Write tests/unit/profile-course.test.ts for `courseSchema`:
  - `title` 1–200, `term` 1–50, `code` ≤ 20.
  - `grade` optional, one of the 16 accepted values, otherwise `INVALID_GRADE`.
  - `credits` 0–99.99, otherwise `INVALID_CREDITS`.
  - `educationId` uuid.
- [X] T086 [P] [US7] Write tests/integration/transcript-import.int.test.ts against `importTranscript({ file, educationId, accessToken })` (lib/profile/transcript-import.server.ts):
  - `columns.pdf` → a preview with no DB rows written (count `transcript_courses` before and after).
  - The response JSON has only the contract fields.
  - Errors: `not-a-pdf.txt` → `NOT_PDF`; `corrupt.pdf` → `UNREADABLE`; `image-only.pdf` → `NO_TEXT`; a 4 MB + 1 byte file → `FILE_TOO_LARGE`; another user's `educationId` → `NOT_FOUND`.
  - After `confirmImportedCourses`, exactly the confirmed rows exist; a second import of the same file marks them `duplicate: true`.
  - One invalid row rejects the whole batch with `field: "courses.<i>.<field>"`.
  - The 301st course → `LIMIT_REACHED`.
  - `saveCourse` for an education entry ID that isn't the user's → `NOT_FOUND`.
- [X] T087 [P] [US7] Write tests/e2e/profile-transcript.spec.ts:
  - US7-2: no school shows "Add a school first".
  - US7-1: add a course by hand.
  - US7-4: an empty grade shows "In progress".
  - US7-3/5: upload `columns.pdf` with `setInputFiles`; the wheel shows "Reading your transcript…"; the review table appears; the `92` row is highlighted; edit one title, untick one row, press "Add N courses"; reload, and the listed courses match the edits.
  - US7-5: Cancel adds nothing.
  - US7-6: uploading `not-a-pdf.txt` shows the NOT_PDF message with "You can add courses by hand".
  - US7-7: deleting the school warns about its courses.

### Implementation for User Story 7

- [X] T088 [US7] Create lib/profile/transcript-parse.ts: — *Done with changes: uses unpdf's `extractTextItems` (x and y per item). Terms are parsed in lib/profile/terms.ts, which also sorts courses chronologically.*
  - `extractLines(pdfBytes)` uses `unpdf`'s `getDocumentProxy` and `getTextContent`, grouping text items into lines by rounded y-position and joining them by x.
  - `parseTranscript(lines): ParsedCourse[]` follows research.md §R5 and contracts/transcript-import.md "Parser contract": term headings (`Fall|Spring|Summer|Winter` and a 4-digit year in either order), the course-row regex with optional code `[A-Z]{2,5}\s?\d{3,4}[A-Z]?`, title, credits `\d{1,2}(\.\d{1,2})?` and a grade token. Accepted grades map exactly; `In Progress`, `IP` or nothing → `null`; any other grade-like token → `null` with `gradeUnrecognized: true`.
  - Every non-course line is dropped. It's a pure function (T084 passes).
- [X] T089 [US7] Add `courseSchema`, `importPreviewSchema` (the exact response shape from contracts/transcript-import.md) and `confirmCoursesSchema` to lib/profile/schemas.ts (T085 passes)
- [X] T090 [US7] Create db/queries/transcript.ts: `listCourses(tx, educationId?)` (grouped by school, ordered by term then code), `saveCourse`, `deleteCourse`, `addConfirmedCourses(tx, educationId, rows)` (validates the parent belongs to the user, enforces the 300 limit, inserts all rows in one statement) and `existingCourseKeys(tx, educationId)` for duplicate marking
- [X] T091 [US7] Create lib/profile/transcript-import.server.ts (`import "server-only"`) with `importTranscript({ file, educationId, accessToken })`, implementing steps 3–9 of contracts/transcript-import.md: — *Done with changes: the 10 s limit is a timer race, since unpdf takes no abort signal.*
  - Size ≤ 4,194,304 bytes; `%PDF-` magic bytes; the education entry belongs to the user through `withRls`.
  - `extractLines` with a 10 s `AbortSignal.timeout`; errors mapped to `UNREADABLE`, `NO_TEXT` or `NO_COURSES`.
  - Duplicates marked, and the output parsed with `importPreviewSchema` before it's returned.
  - Never log file contents, only the error code and the duration (T086 passes for the preview and errors).
- [X] T092 [US7] Create app/api/profile/transcript/route.ts with `POST`:
  - `getUserSession()`, else `401`.
  - Reject `Content-Length` > 4 MB + 64 KB with `413 FILE_TOO_LARGE` before reading the body.
  - Read `request.formData()`, call `importTranscript`, and map error codes to HTTP statuses (413, 415, 422, 404) with the JSON body `{ code }`.
  - Add no `bodySizeLimit` change to next.config.ts (research.md §R4).
- [X] T093 [US7] Add the `saveCourse`, `confirmImportedCourses` and `deleteEntry('course')` actions to app/actions/profile.ts (T086 passes in full)
- [X] T094 [P] [US7] Create components/profile/CourseForm.tsx: a school Select (when the user has more than one), Code, Title, Term (hint "For example Fall 2025"), a Grade Select ("No grade yet (in progress)" plus the 16 grades) and Credits, with useDraft (`course:*`)
- [X] T095 [US7] Create components/profile/TranscriptReview.tsx: — *Done with changes: one upload per school, in that school's section; the error messages are `transcriptImportMessage` in lib/profile/messages.ts.*
  - A file input (`accept="application/pdf"`) that POSTs `FormData` to `/api/profile/transcript` with `fetch`, showing `WheelLoader` with "Reading your transcript…" while it waits, and error messages from `messages.ts` that always add "You can add courses by hand below".
  - The editable review table: include Checkbox (duplicates start unticked), Code, Title, Term, a Grade Select and Credits. Rows with `term: null` or `gradeUnrecognized` are highlighted with `bg-surface-2` and a short note.
  - "Add a row", Cancel (discards the preview), and "Add N courses" → `confirmImportedCourses`, with row field errors shown by index.
- [X] T096 [US7] Wire the transcript into `/setup/transcript` (the "Add a school first" state when there's no education entry; per school: course list, CourseForm, TranscriptReview; StepFooter shows "Finish") and the `/profile` Transcript section, including `/profile/course/[id]`. Run T087 — *Done with changes: on `/profile`, a course is added on `/profile/course/new`; uploads sit in each school's section on both pages.*

**Checkpoint**: All seven stories work on their own and together.

---

## Phase 10: Polish & Cross-Cutting Concerns

- [X] T097 [P] Accessibility pass on every new page: one `h1` per page, labelled controls, visible focus, DeleteConfirm focus handling, keyboard-only setup walkthrough, and AA contrast (gold never on text, `text-fg-3` never used). Fix what fails — *Done with changes: course cards under a school heading are `h4`. Every page has one `h1`; no gold text; `text-fg-3` is never used (token guard).*
- [X] T098 [P] Confirm no profile query uses `adminDb`: `grep -rn "adminDb" db/queries app lib` must show only db/queries/users.ts and the existing 001 uses (Principle V) — *Done: only db/queries/users.ts and the existing 001 lib/auth/rate-limit.ts use adminDb.*
- [X] T099 [P] Update specs/002-user-profile/spec.md **Status** to "Implemented". Record any behavior that changed during implementation in spec.md first, then mark the affected tasks "*Done with changes: …*" as 001 did (Principle VII) — *Done: no behavior in spec.md changed during implementation; the quickstart traceability table now names the real test files.*
- [X] T100 Run the quickstart.md §3 manual walkthrough and §4 automated checks: `npm run typecheck`, `npm run lint`, `npm test`, then stop `npm run dev` and run `npm run test:e2e`. Everything must be green, including every feature 001 suite — *Done with changes: §4 is green (297/297 Vitest, 73/73 e2e). §3 was not clicked through by hand; every step of it is covered by an e2e test. 001's reset.int.test.ts failed once from clock skew between Docker and the host (its upper bound is exactly 15 minutes) and passed on every rerun.*
- [X] T101 Commit AGENTS.md if `next dev` rewrote it (see its note), and push `002-profile` for the pull request into `dev`

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none. T003 needs T002.
- **Foundational (Phase 2)**: needs Setup, and blocks every user story. Within it:
  - T005 → T006 → T007 → T008 → T009 → T010 → T011 (spec first, then tests, then code).
  - T012 → T013 → T014.
  - T015–T017 and the UI components T018–T022 can run in parallel once T014 is done.
  - Drafts: T023 → T024 → T025 → T026, with T027 in parallel.
- **US1 (Phase 3)**: needs Foundational. It's the MVP.
- **US2 (Phase 4)**: needs US1 (the contact step creates the profile row that progress lives on).
- **US3 (Phase 5)**: needs Foundational and US2's step pages (T046) and profile page (T047).
- **US4 (Phase 6)**: needs T046 and T047. It is independent of US3, but reuses EntryList and DeleteConfirm from US3 (T058, T060). If you build US4 before US3, build those two first.
- **US5 (Phase 7)**: needs T046, T047, AccomplishmentsField (T057) and EntryList (T060).
- **US6 (Phase 8)**: needs US5's skills.ts (T073) and ReorderButtons (T075).
- **US7 (Phase 9)**: needs US4 (a course belongs to an education entry).
- **Polish (Phase 10)**: needs all the stories you plan to ship.

### Within each story

The tests are written and seen failing first, then schemas, then queries, then actions, then components, then wiring into the pages, then the story's tests run green.

### Parallel opportunities

- Phase 1: T002 and T004.
- Phase 2: T016, T017 and T018–T021 together after T014; T027 alongside T026.
- Every story's test tasks marked [P] can be written together (for example T028 and T029; T038–T041; T084–T087).
- After US2: US3 and US4 in parallel (two people), then US5 and US6, then US7.

## Parallel Example: User Story 2

```text
# Write all four test files together, then see them fail:
T038 tests/unit/setup-steps.test.ts
T039 tests/integration/setup-progress.int.test.ts
T040 tests/e2e/profile-setup.spec.ts
T041 tests/e2e/profile-drafts.spec.ts

# Then, in parallel where marked:
T042 lib/profile/setup-steps.ts   (with T043/T044 on the query side)
```

## Implementation Strategy

### MVP first (User Story 1 only)

1. Phase 1 (Setup) and Phase 2 (Foundational), including the 001 routing change.
2. Phase 3 (US1): the contact step works at http://localhost:3000/setup/contact.
3. **Stop and check**: sign up, save contact details, run T029 and every 001 suite.

### Incremental delivery

1. US1, then US2: a resumable setup with an editable profile.
2. US3: experience (all P1 stories done).
3. US4 → US5 → US6 (P2), checking each one on its own.
4. US7 (P3): transcript upload and review.
5. Polish, then the PR into `dev`.

## Notes

- [P] = different files, with no dependency on incomplete tasks.
- Mark a task `[X]` when it's done. If it changed during implementation, add "*Done with changes: …*" as specs/001-user-auth/tasks.md does.
- Commit after each task or small group of tasks.
- Every new UI string lives in its component or in lib/profile/messages.ts. There are no raw colors, arbitrary Tailwind values or inline styles (the token guard enforces this).
