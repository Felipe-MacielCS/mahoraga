# Data Model: User Profile

Every table lives in `public`, is defined in `db/schema.ts` with Drizzle, and is migrated by `npm run db:generate` (Drizzle writes SQL into `supabase/migrations`) and then `npm run db:reset` (the Supabase CLI applies it). Feature 001's `public.users` gains no columns. This feature starts setting its existing `profile_setup_complete` flag.

## Rules shared by every table

- **Owner column**: `user_id uuid not null default auth.uid()`, referencing `public.users(id) on delete cascade`.
- **RLS**: `.enableRLS()` plus four `pgPolicy` entries for `authenticatedRole` (`select`, `insert`, `update`, `delete`), each with `using` and (where it applies) `withCheck` equal to `user_id = (select auth.uid())` ([research.md §R1](./research.md)). There are no policies for `anon`.
- **Permanent IDs**: `id uuid primary key default gen_random_uuid()` on every entry table and on `accomplishments`, never updated ([§R2](./research.md)).
- **Composite parent keys**: every parent table has `unique (id, user_id)`, and child tables reference `(parent_id, user_id)`, so a child can't point at another user's parent.
- **Timestamps**: `created_at` and `updated_at` (`timestamptz not null default now()`). `updated_at` is set by the query code on every update.
- **Months**: entry dates are `date` columns that always hold the first day of a month (check `extract(day from col) = 1`).
- **Text**: stored trimmed. Required text columns have check `length(trim(col)) > 0`, and the length caps are in the column notes.
- **Access**: all reads and writes go through `withRls`, except for `markProfileSetupComplete` (see Server operations).

## `profiles`: one per user (contact details and setup progress)

| Column | Type | Rules |
|--------|------|-------|
| `user_id` | `uuid` **primary key** | `default auth.uid()`, references `users.id` on delete cascade |
| `full_name` | `text not null` | 1–200 characters (FR-002) |
| `preferred_name` | `text` | ≤ 200 characters. Resume name = `coalesce(preferred_name, full_name)` (FR-007) |
| `contact_email` | `text not null` | Normalized email, ≤ 254. Pre-filled from `auth.users.email` in the form only, never copied afterwards (FR-003) |
| `phone` | `text` | E.164 (`^\+[1-9]\d{7,14}$`) |
| `linkedin_url`, `github_url`, `website_url` | `text` | Normalized `https://` URL, ≤ 2048. LinkedIn and GitHub host checks are in Zod ([§R7](./research.md)) |
| `setup_step` | `text not null default 'contact'` | Check: one of `contact`, `experience`, `education`, `projects`, `skills`, `transcript` |
| `skipped_steps` | `text[] not null default '{}'` | Subset of the step names except `contact` (FR-010) |
| `created_at`, `updated_at` | `timestamptz` | |

There is no location column (FR-008). The row is created by the first `saveContact`. Before that, the setup step is `contact`.

## `experience_entries`

| Column | Type | Rules |
|--------|------|-------|
| `id` | `uuid` PK | permanent |
| `user_id` | `uuid` | owner. `unique (id, user_id)` |
| `title`, `organization` | `text not null` | 1–200 each |
| `role_type` | `text` | ≤ 50, free text as typed (FR-017) |
| `start_month` | `date not null` | first of month |
| `end_month` | `date` | first of month. Check `end_month >= start_month` |
| `is_current` | `boolean not null default false` | Check `is_current = (end_month is null)`: exactly one of the two |

**Order** (FR-019g): `is_current desc, end_month desc nulls first, start_month desc`.

## `education_entries`

| Column | Type | Rules |
|--------|------|-------|
| `id` | `uuid` PK | permanent. `unique (id, user_id)` |
| `user_id` | `uuid` | owner |
| `school`, `credential` | `text not null` | 1–200 each |
| `field_of_study` | `text` | ≤ 200 |
| `start_month`, `end_month` | `date` | first of month, both optional. `end_month` is the graduation month; a future value means expected graduation. Check `end_month >= start_month` when both are set |
| `gpa` | `numeric(4,2)` | Check `gpa >= 0 and gpa <= gpa_scale` |
| `gpa_scale` | `numeric(3,1)` | Check one of 4.0, 4.3, 5.0, 10.0. Check `(gpa is null) = (gpa_scale is null)` |
| `honors` | `text` | ≤ 200 |

**Order** (FR-019g): in progress (`end_month is null or end_month > current month`) first, then `end_month desc nulls first`, `start_month desc`. The GPA is never computed from courses (FR-018a).

## `project_entries`

| Column | Type | Rules |
|--------|------|-------|
| `id` | `uuid` PK | permanent. `unique (id, user_id)` |
| `user_id` | `uuid` | owner |
| `name` | `text not null` | 1–200 |
| `role` | `text` | ≤ 200 |
| `start_month`, `end_month` | `date` | optional, first of month, `end >= start` |
| `url` | `text` | normalized URL ≤ 2048 |
| `position` | `integer not null` | user-set order (FR-019h). `unique (user_id, position) deferrable initially deferred`, so swaps in one transaction pass |

## `accomplishments`: bullets of an experience or project entry

| Column | Type | Rules |
|--------|------|-------|
| `id` | `uuid` PK | permanent. Its own ID so a resume bullet can cite it (spec Key Entities) |
| `user_id` | `uuid` | owner |
| `experience_id` | `uuid` | `(experience_id, user_id) → experience_entries(id, user_id) on delete cascade` |
| `project_id` | `uuid` | `(project_id, user_id) → project_entries(id, user_id) on delete cascade` |
| `text` | `text not null` | 1–500 |
| `position` | `integer not null` | order within its entry |

Check `num_nonnulls(experience_id, project_id) = 1`. At most 30 per entry, checked in the action. An entry must keep at least one accomplishment (FR-017, FR-019), also checked in the action. Editing sends existing IDs back, so unchanged bullets keep their IDs ([§R2](./research.md)).

## `skills`

| Column | Type | Rules |
|--------|------|-------|
| `id` | `uuid` PK | permanent. `unique (id, user_id)` |
| `user_id` | `uuid` | owner |
| `name` | `text not null` | 1–100, as typed (trimmed) |
| `name_key` | `text not null` | `lower`, trimmed, inner spaces collapsed. **`unique (user_id, name_key)`** (FR-019a) |
| `category` | `text` | ≤ 50 |
| `position` | `integer not null` | user-set order, deferrable unique per user like projects |

## `project_skills`: skills used on a project (FR-019i)

| Column | Type | Rules |
|--------|------|-------|
| `project_id` | `uuid` | `(project_id, user_id) → project_entries(id, user_id) on delete cascade` |
| `skill_id` | `uuid` | `(skill_id, user_id) → skills(id, user_id) on delete cascade` |
| `user_id` | `uuid` | owner |

Primary key `(project_id, skill_id)`. A link is a relationship, not an entry, so it has no permanent ID of its own.

## `transcript_courses`

| Column | Type | Rules |
|--------|------|-------|
| `id` | `uuid` PK | permanent |
| `user_id` | `uuid` | owner |
| `education_id` | `uuid not null` | `(education_id, user_id) → education_entries(id, user_id) on delete cascade` (FR-015 warns first) |
| `code` | `text` | ≤ 20 |
| `title` | `text not null` | 1–200 |
| `term` | `text not null` | 1–50, for example `Fall 2025` |
| `grade` | `text` | Check one of `A+ A A- B+ B B- C+ C C- D+ D D- F Pass Fail Withdrawn`. Null means in progress (FR-019b) |
| `credits` | `numeric(4,2)` | 0–99.99 |

## `profile_drafts` ([§R3](./research.md))

| Column | Type | Rules |
|--------|------|-------|
| `user_id` | `uuid` | owner |
| `form_key` | `text` | `contact`, or `<kind>:new` / `<kind>:<uuid>` with kind one of `experience`, `education`, `project`, `course`; or `tailor` (the pasted job description, owned by feature 003) |
| `data` | `jsonb not null` | Parsed by the lenient draft schema. ≤ 32 KB (check `pg_column_size(data) <= 32768`); the `tailor` draft holds `{ jobDescription }` up to 15,000 characters and may use up to 64 KB (specs/003-resume-tailoring/data-model.md) |
| `updated_at` | `timestamptz` | |

Primary key `(user_id, form_key)`. Drafts have no permanent IDs and are never read by anything except the form they belong to (FR-012c). Saving the real entry deletes its draft in the same transaction. Deleting an entry deletes its draft.

## Limits (spec Assumptions)

Checked in the Server Actions before inserting, inside the same `withRls` transaction: 50 entries per section, 30 accomplishments per entry, 200 skills, 300 transcript courses. A limit hit returns `LIMIT_REACHED` ([contracts/profile-actions.md](./contracts/profile-actions.md)).

## Server operations

| Function (`db/queries/…`) | Connection | Purpose |
|---------------------------|------------|---------|
| `profile.ts`: `getProfile`, `saveContact`, `setSetupStep`, `skipStep` | `withRls` | contact details and progress |
| `entries.ts`: `list…`, `save…`, `delete…`, `moveEntry`, `reorder` for each section | `withRls` | entries and their accomplishments |
| `skills.ts`: `listSkills`, `addSkill`, `resolveSkills(names)`, `renameSkill`, `projectsUsingSkill`, `deleteSkill` | `withRls` | skills and project links |
| `transcript.ts`: `listCourses`, `saveCourse`, `addConfirmedCourses`, `deleteCourse` | `withRls` | transcript |
| `drafts.ts`: `getDraft`, `saveDraft`, `discardDraft` | `withRls` | auto-save |
| `users.ts`: **`markProfileSetupComplete(userId)`** (new) | `adminDb` | `update users set profile_setup_complete = true where id = $1`. The only privileged write. The ID comes from `getCurrentUser()` ([§R6](./research.md)) |
| `users.ts`: `getAuthFlags` (changed) | `withRls` | also returns `profileSetupComplete`, used for post-sign-in routing |

## State: setup progress

```text
(no profile row) ──saveContact──▶ setup_step=experience
experience ─Next/Skip─▶ education ─Next/Skip─▶ projects ─Next/Skip─▶ skills ─Next/Skip─▶ transcript
transcript ─Finish/Skip─▶ users.profile_setup_complete = true ──▶ /dashboard
```

"Skip" also adds the step to `skipped_steps`. "Next" with entries saved removes it from `skipped_steps`. Going back to an earlier step never moves `setup_step` backwards. While setup is incomplete, every sign-in goes to `/setup`, which redirects to `/setup/<setup_step>` (FR-012b). The flag is never set back to false.
