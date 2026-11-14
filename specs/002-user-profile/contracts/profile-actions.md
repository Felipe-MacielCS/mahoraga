# Contract: Profile Server Actions

All actions live in `app/actions/profile.ts` (`'use server'`). Each one:

1. resolves the user with `getCurrentUser()` and the access token from the Supabase session, and never accepts a user ID from the browser;
2. parses its input with Zod (`lib/profile/schemas.ts`);
3. runs every query in one `withRls(accessToken, tx => …)` transaction;
4. returns a `ProfileResult`, or calls `redirect()` outside any `try`/`catch` (as in 001);
5. calls `refresh()` (`next/cache`) after a successful write so the page shows the saved data.

```ts
type ProfileResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; code: ProfileErrorCode; field?: string; max?: number };   // field = form field name; max = length limit, set with TOO_LONG

type ProfileErrorCode =
  | "REQUIRED"            // empty or spaces only
  | "TOO_LONG"
  | "INVALID_EMAIL" | "INVALID_PHONE" | "INVALID_URL"
  | "NOT_LINKEDIN" | "NOT_GITHUB"
  | "INVALID_MONTH" | "END_BEFORE_START"
  | "INVALID_GPA" | "GPA_SCALE_REQUIRED"
  | "INVALID_GRADE" | "INVALID_CREDITS"
  | "ACCOMPLISHMENT_REQUIRED"
  | "DUPLICATE_SKILL"      // US6-2
  | "SCHOOL_REQUIRED"      // course without an education entry (US7-2)
  | "LIMIT_REACHED"
  | "NOT_FOUND"            // missing or another user's id (FR-025): same code for both
  | "UNKNOWN";
```

`lib/profile/messages.ts` maps each code to one fixed message that names the field, for example `INVALID_PHONE` → "Enter a phone number, like (555) 123-4567 or +44 20 7946 0958." (SC-007). `TOO_LONG` is the one message with a number in it: it uses `max`, for example "Title can be at most 200 characters." (spec edge case "Very long text").

## Contact and setup

| Action | Input | Success | Failure codes |
|--------|-------|---------|---------------|
| `saveContact` | `fullName`, `preferredName?`, `contactEmail`, `phone?`, `linkedinUrl?`, `githubUrl?`, `websiteUrl?`, `inSetup` | Upserts `profiles`, deletes the `contact` draft. In setup: sets `setup_step` to at least `experience`, then `redirect('/setup/experience')` | `REQUIRED`, `TOO_LONG`, `INVALID_EMAIL`, `INVALID_PHONE`, `INVALID_URL`, `NOT_LINKEDIN`, `NOT_GITHUB` |
| `advanceSetup` | `from` (step), `skipped` (boolean) | Updates `skipped_steps` and moves `setup_step` forward (never back). From `transcript`: `markProfileSetupComplete(user.id)` (adminDb), then `redirect('/dashboard')`; otherwise `redirect('/setup/<next>')` | `NOT_FOUND` if there's no profile row yet (contact not saved) |

## Entries (experience, education, project)

| Action | Input | Success | Failure codes |
|--------|-------|---------|---------------|
| `saveExperience` | `id?`, `title`, `organization`, `roleType?`, `startMonth`, `endMonth?`, `isCurrent`, `accomplishments: { id?, text }[]` | Insert (new ID) or update by `id`. Accomplishments: update rows that have an ID, insert those without one, delete the omitted ones, set `position` by order. Deletes the draft | `REQUIRED`, `TOO_LONG`, `INVALID_MONTH`, `END_BEFORE_START`, `ACCOMPLISHMENT_REQUIRED`, `LIMIT_REACHED`, `NOT_FOUND` |
| `saveEducation` | `id?`, `school`, `credential`, `fieldOfStudy?`, `startMonth?`, `endMonth?`, `gpa?`, `gpaScale?`, `honors?` | Insert or update | `REQUIRED`, `TOO_LONG`, `INVALID_MONTH`, `END_BEFORE_START`, `INVALID_GPA`, `GPA_SCALE_REQUIRED`, `LIMIT_REACHED`, `NOT_FOUND` |
| `saveProject` | `id?`, `name`, `role?`, `startMonth?`, `endMonth?`, `url?`, `skills: string[]`, `accomplishments: { id?, text }[]` | As for experience; `skills` resolved by `resolveSkills` (match by `name_key` or create at the end) and the links replaced ([research.md §R9](../research.md)). New projects go at the end | as for experience, plus `INVALID_URL` |
| `deleteEntry` | `kind`, `id`, `confirmed: true` | Deletes the entry (cascades to its accomplishments, courses and links) and its draft | `NOT_FOUND` |
| `entryDeletionImpact` | `kind`, `id` | `{ courses: number }` for education, so the confirm dialog can warn (FR-015) | `NOT_FOUND` |
| `moveEntry` | `kind` (`project` or `skill`), `id`, `direction` (`up` or `down`) | Swaps `position` with the neighbor in one transaction (keyboard alternative, FR-019h) | `NOT_FOUND` |
| `reorder` | `kind` (`project` or `skill`), `orderedIds: uuid[]` | Rewrites positions 0..n-1. Must be exactly the user's current set of IDs | `NOT_FOUND` (set mismatch) |

## Skills

| Action | Input | Success | Failure codes |
|--------|-------|---------|---------------|
| `addSkill` | `name`, `category?` | Insert at the end | `REQUIRED`, `TOO_LONG`, `DUPLICATE_SKILL`, `LIMIT_REACHED` |
| `updateSkill` | `id`, `name`, `category?` | Rename (all project links show the new name) | as above, `NOT_FOUND` |
| `skillDeletionImpact` | `id` | `{ projects: { id, name }[] }` (US6-3) | `NOT_FOUND` |
| `deleteSkill` | `id`, `confirmed: true` | Delete (cascades to the links) | `NOT_FOUND` |

## Transcript

| Action | Input | Success | Failure codes |
|--------|-------|---------|---------------|
| `saveCourse` | `id?`, `educationId`, `code?`, `title`, `term`, `grade?`, `credits?` | Insert or update. No grade = in progress | `REQUIRED`, `TOO_LONG`, `INVALID_GRADE`, `INVALID_CREDITS`, `SCHOOL_REQUIRED`, `LIMIT_REACHED`, `NOT_FOUND` |
| `confirmImportedCourses` | `educationId`, `courses: { code?, title, term, grade?, credits? }[]` (the reviewed rows) | Inserts exactly these rows in one transaction (FR-019d). All rows are checked first; one bad row rejects the whole batch, with its index | as for `saveCourse`, plus `field: "courses.<index>.<field>"` |

Reading the PDF is a route handler, not an action: [transcript-import.md](./transcript-import.md).

## Drafts

| Action | Input | Success | Failure codes |
|--------|-------|---------|---------------|
| `saveDraft` | `formKey`, `values` (flat record of strings, booleans and string arrays) | Upserts `profile_drafts`. Lenient schema: no required fields, each string ≤ 2,000 characters, total ≤ 32 KB. The `tailor` key (feature 003) holds only `jobDescription`, up to 15,000 characters and 64 KB. Does not call `refresh()` | `TOO_LONG`, `NOT_FOUND` (a `formKey` ID that isn't the user's entry) |
| `discardDraft` | `formKey` | Deletes the draft ("discard changes") | none |

Client behavior (`components/profile/useDraft.ts`): debounce 1.5 s, at most one save in flight with the newest values queued, status text `Saving…` / `Saved` / `Not saved, retrying` (retry with backoff when back online), and a `beforeunload` warning only while unsaved or failed (FR-016).
