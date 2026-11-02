# Research: User Profile

Decisions made while planning [spec.md](./spec.md). Each one gives the decision, why, and what was rejected. Feature 001's decisions ([../001-user-auth/research.md](../001-user-auth/research.md)) still apply, in particular §R4 (session checks with Cache Components), §R8 (test-first) and §R9 (Drizzle with RLS).

## R1. Tables and row level security

- **Decision**: One table per entity in [data-model.md](./data-model.md), all defined in `db/schema.ts` with Drizzle. Every table has a `user_id` column defaulting to `auth.uid()`, `.enableRLS()`, and one `pgPolicy` per operation (select, insert, update, delete) for `authenticatedRole`, with `using` and `with check` both `user_id = (select auth.uid())`. Child tables (accomplishments, transcript courses, project–skill links) use **composite foreign keys** `(parent_id, user_id) → parent(id, user_id)`, so a row can never point at another user's parent even if a policy were wrong.
- **Rationale**: Principle V wants protection enforced by the database. Composite keys are a second, structural guarantee for the one thing RLS alone doesn't check: that a child's parent belongs to the same user.
- **Access path**: Every profile read and write runs through `withRls(accessToken, …)`. `adminDb` is used for one named operation only: setting `users.profile_setup_complete` (R6).
- **Alternatives rejected**: a single JSON column holding the whole profile (no per-entry IDs, no constraints, Principle I harder to verify); supabase-js queries from the browser (rejected in 001 R9, and it would spread data access over two paths).

## R2. Permanent identifiers (FR-020 to FR-022)

- **Decision**: Every entry table and `accomplishments` use `uuid` primary keys from `gen_random_uuid()` (random, version 4). Updates never touch `id`. Reordering changes only a `position` column. Edits are `UPDATE`s, never delete-and-reinsert, including accomplishments inside an entry: the form sends each existing accomplishment's id back, and only rows without an id are inserted.
- **Rationale**: Random UUIDs are never handed out twice in practice (122 random bits), so a deleted entry's ID is never reused. They also don't reveal how many entries exist.
- **Alternatives rejected**: sequential integer IDs (can be guessed, and they reveal counts); a registry table that remembers every deleted ID (protects against a collision that won't happen, at the cost of one more table).
- **Verify**: integration tests that edit an entry and its accomplishments and compare IDs before and after (SC-003).

## R3. Drafts and auto-save (FR-012c, FR-016)

- **Decision**: A `profile_drafts` table keyed by `(user_id, form_key)` holds what is typed into a form as `jsonb`. The client form calls the Server Action `saveDraft(formKey, values)` 1.5 seconds after the last keystroke, which is inside the spec's 3-second limit. The action parses the values with a **lenient** Zod schema (strings and booleans only, length-capped, no required fields) and upserts them. Saving the real entry deletes its draft in the same transaction. A `beforeunload` warning is active only while a draft save is pending or has failed.
- **Form keys**: `contact`, `experience:new`, `experience:<id>`, and likewise for `education`, `project` and `course`. A `skill:new` draft is not kept, because a skill is a single field that saves straight away.
- **Rationale**: Drafts are kept apart from the real entries, so they never get permanent IDs and later features can't read them by mistake (FR-012c). Storing them on the server, not in the browser, means a draft survives a change of device or browser and lives under the same RLS.
- **Alternatives rejected**: `localStorage` (lost on another device, and Mahoraga doesn't store user data in the browser); saving invalid values straight into the entry tables (breaks the constraints, and later features would see half-finished entries).

## R4. Transcript upload: size limit and transport

- **Decision**: The upload is a `multipart/form-data` POST to the route handler `POST /api/profile/transcript`, not a Server Action. The limit is **4 MB**. The handler checks `Content-Length` first and then the real byte count, and refuses anything larger before parsing it. The spec's Assumptions now say 4 MB, changed from 5 MB.
- **Rationale**: Server Actions accept only 1 MB by default (`serverActions.bodySizeLimit` in the Next 16 docs), and raising that limit applies to every action in the app. Vercel's free tier refuses request bodies over 4.5 MB, so a 5 MB file could never reach the server in production (Principle II). A route handler keeps the larger limit to one endpoint.
- **Alternatives rejected**: raising `bodySizeLimit` app-wide (widens the denial-of-service surface for every action); uploading to Supabase Storage first (stores the file, which FR-019e forbids, and adds a bucket to secure).

## R5. Reading courses from a PDF (FR-019c to FR-019f, SC-009)

- **Decision**: Extract the text on the server with **`unpdf`** (Mozilla's pdf.js packaged for serverless, no native dependencies, MIT). Then turn the text into course rows with a **deterministic parser** in `lib/profile/transcript-parse.ts`, with **no AI**:
  1. Rebuild lines from pdf.js text items by their y-position.
  2. Track the current term from headings such as `Fall 2025`, `Spring 2026` or `2025 Fall`.
  3. Match course rows: an optional course code (`[A-Z]{2,5}\s?\d{3,4}[A-Z]?`), a title, and optional credits (`\d{1,2}(\.\d{1,2})?`) and grade (one of the accepted grades, or a token in the grade column). Every grade outside the accepted list becomes "no grade, highlighted" (spec edge case).
  4. Drop every line that isn't a course row. Header lines with the student's name, ID, address or birth date therefore never leave the parser.
- **Privacy**: the file and the extracted text exist only in memory during the request. Only the parsed course rows are returned to the browser, and nothing is stored until the user confirms (FR-019d, FR-019e).
- **Rationale**: Principle V forbids sending personal identifiers to AI, and a transcript's header is almost entirely identifiers. Removing them reliably before an AI call is hard to guarantee. A deterministic parser can't leak anything, costs nothing (Principle II), needs no shared AI interface yet (Principle IV), and is fully testable with fixtures. The review step catches parsing misses, which is why the spec requires it.
- **Accuracy target**: SC-009 (90% of courses correct) is measured on the fake fixture transcripts in `tests/fixtures/transcripts/`, which cover two common layouts (code, title, credits, grade in columns; and term headings with course lists).
- **Alternatives rejected**: an AI model through Gemini or Groq (best on unusual layouts, but it needs the shared AI interface, which doesn't exist yet, plus reliable redaction and quota handling; it can be added later behind that interface without changing the review flow); OCR for scanned PDFs (heavy and slow, and the spec already accepts that image-only PDFs may fail).
- **Failure modes**: wrong type (checked by the `%PDF-` magic bytes, not just the extension), over 4 MB, encrypted or corrupt, no text layer, or zero courses found. Each one returns a specific error code ([contracts/transcript-import.md](./contracts/transcript-import.md)), and manual entry stays available.

## R6. Setup progress and the routing change (FR-011, FR-012a, FR-012b)

- **Decision**:
  - `profiles.setup_step` records the step reached (`contact`, then `experience`, `education`, `projects`, `skills`, `transcript`), and `profiles.skipped_steps` holds the steps the user skipped.
  - Completing setup sets the existing flag `users.profile_setup_complete = true` through one new named `adminDb` operation, `markProfileSetupComplete(userId)`. The user ID comes from the verified session.
  - `postSignInDestination` changes from `(firstSignIn)` to `(setupComplete)`: `/setup` until the flag is true, then `/dashboard`.
  - `/setup` redirects to `/setup/<step reached>`.
  - `claimFirstSignIn` still records `first_signed_in_at`, but routing no longer depends on it.
- **Rationale**: Feature 001 created `profile_setup_complete` for this purpose, and its data model says routing on it requires changing 001's FR-019, FR-020 and the "first sign-in abandoned" edge case first. `public.users` has no update policy, so users can't change their own auth flags. That rules out a user-writable update policy, and leaves the narrow named operation.
- **Order of work (Principle VII)**: update `specs/001-user-auth/spec.md` and its data-model note first, then the routing unit tests, then the code.
- **E2E impact**: the dedicated returning test account must have `profile_setup_complete = true`, otherwise `signInAsTestUser` would land on `/setup`. The Playwright global setup sets it.

## R7. Validation (Principle III)

- **Decision**: Zod schemas in `lib/profile/schemas.ts` for every action and for the upload response, following `lib/auth/schemas.ts`: error messages are codes, and `lib/profile/messages.ts` maps each code to its copy.
  - **Text**: trimmed. A value of only spaces counts as empty. Length caps come from the spec's Assumptions.
  - **Email**: `z.email()` after trimming and lowercasing (the same `normalizeEmail` as 001).
  - **Phone**, with no library:
    - Strip spaces, dashes, dots and parentheses.
    - 10 digits become `+1` and those digits.
    - 11 digits starting with 1 become `+` and those digits.
    - A leading `+` must be followed by 8 to 15 digits (E.164).
    - Store E.164, and display it formatted.
  - **Links**: add `https://` when there's no scheme, then `z.url()` with `http`/`https` only. LinkedIn must be `linkedin.com` or a subdomain of it, and GitHub must be `github.com`. Store the normalized URL.
  - **Dates**: `YYYY-MM` from a month input, stored as the first day of that month.
  - **GPA**: a decimal from 0 to the chosen scale, with at most 2 decimal places.
- **Alternatives rejected**: `libphonenumber-js` (about 80 KB for a rule the spec only needs loosely; can be added later if users hit problems).

## R8. Ordering (FR-019g, FR-019h)

- **Decision**:
  - **Experience and education** are sorted in the query: current or in-progress first, then `end_month desc nulls first`, then `start_month desc`.
  - **Projects and skills** have an integer `position` column. A new item gets `max(position) + 1`.
  - **Reordering:** the action `moveEntry(kind, id, direction)` swaps positions with the neighbor in one transaction. Dragging works with the browser's built-in drag and drop and calls `reorder(kind, orderedIds)`.
  - The keyboard-only alternative is a pair of "Move up" and "Move down" icon buttons on every row, which also work on touch screens, where built-in drag and drop doesn't.
- **Alternatives rejected**: a drag-and-drop library such as dnd-kit (a new dependency, when the up/down buttons already give accessible reordering); fractional positions (only useful for very long lists).

## R9. Skills linked to projects (FR-019a, FR-019i)

- **Decision**: `skills.name_key` stores the name trimmed, lowercased, with inner spaces collapsed, and a unique index on `(user_id, name_key)` enforces FR-019a. A project's skills are a `project_skills` join table. When a project is saved, each skill typed in is matched by `name_key` or inserted at the end of the list, with `insert … on conflict (user_id, name_key) do nothing returning …` followed by a select, inside the same `withRls` transaction. Renaming a skill updates one row, so every project shows the new name. Removing a skill first returns the projects that use it; after confirmation, deleting it cascades to the links.

## R10. UI building blocks (Principle XI)

- **Decision**:
  - Reuse `TextField`, `Button`, `IconButton`, `FormMessage`, `Divider`, `Toast` and `WheelLoader`.
  - Add four shared components to `components/ui`, built only from existing tokens:
    - `TextArea` (accomplishments).
    - `Select` (GPA scale, grade).
    - `Checkbox` ("current role").
    - `Stepper` (the setup progress indicator).
  - Profile-specific components go in `components/profile/`. `design/` has no profile screens, so the layouts follow the existing `AuthPanel` and `TopNav` patterns and the design tokens.
  - The token-guard unit test already covers `components/**`.
  - The TopNav gets a "Profile" link (FR-013).
- **Draft status** is shown as quiet small text ("Saved" / "Saving…" / "Not saved, retrying"). The wheel is used only while an upload is being read, because it's the only allowed loading indicator.

## R11. New dependencies (Principle X)

| Dependency | Reason |
|------------|--------|
| `unpdf@1.9.1` | Extracts text from transcript PDFs on the server (R5). Serverless build of pdf.js, no native modules, MIT. Pinned to a release more than two weeks old (2.x came out in the last week) |

No other new runtime or dev dependency. The fake PDF fixtures are built by a small test helper (`tests/helpers/pdf.ts`) that writes minimal text PDFs, so no PDF-writing library is needed.

## R12. Testing strategy

Unchanged from 001 §R8: for each user story, write its tests and watch them fail before the code exists.

| Layer | Covers |
|-------|--------|
| Unit (`tests/unit/`) | profile schemas (phone, links, dates, GPA, grades), skill name keys, setup-step logic, routing with `setupComplete`, transcript parser against the fixtures |
| Integration (`tests/integration/`) | RLS on all nine tables (cross-user read, insert, update, delete), composite-key protection, IDs stable across edits, cascades, skill de-duplication, drafts lifecycle, `markProfileSetupComplete` |
| E2E (`tests/e2e/`) | US1 contact form, US2 skip and resume with drafts, US3 to US6 entry flows and reordering, US7 upload, review and confirm with a fixture PDF; the existing 001 suites with the updated routing |
