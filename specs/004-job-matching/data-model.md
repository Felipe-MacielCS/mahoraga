# Data Model: Job Matching

New tables in `db/schema.ts`, one Drizzle migration, applied with the Supabase CLI. RLS is on for every table. User-owned rows use 002's `ownerId()` column (`user_id`, default `auth.uid()`, FK to `users` on delete cascade).

| Table | Holds | Users can | Written by |
|-------|-------|-----------|------------|
| `job_preferences` | one row per user: search preferences | select, insert, update, delete own | the user (Server Action with `withRls`) |
| `job_searches` | one row per search: status, counts, per-source status | select own | server only (`adminDb`, user id from the session) |
| `found_jobs` | the jobs kept by the user's latest search | select own | server only |
| `job_postings` | shared cache of public postings | nothing | server only |
| `job_source_state` | per source: last fetch, cached `robots.txt` | nothing | server only |
| `tailored_resumes` *(003)* | gains the found job snapshot | unchanged | unchanged |

Searches and found jobs are server-only writes for the same reason as 003's generation events: users must not be able to erase their daily usage or insert jobs the AI never reviewed.

## `job_preferences`

| Column | Type | Rules |
|--------|------|-------|
| `user_id` | uuid PK | owner |
| `location` | text null | trimmed, 2 to 100 characters when set |
| `include_remote` | boolean | default true |
| `remote_only` | boolean | default false; when true, `location` is ignored |
| `role_kinds` | text[] | each in `internship`, `part_time`, `full_time`, `contract`; empty means any |
| `updated_at` | timestamptz | |

Check: `role_kinds <@ array['internship','part_time','full_time','contract']`.

## `job_searches`

| Column | Type | Rules |
|--------|------|-------|
| `id` | uuid PK | |
| `user_id` | uuid | owner |
| `status` | text | `running`, `success`, `partial` (some sources failed or the AI review stopped), `no_results`, `failed` (every source failed), `daily_limit` |
| `counts_toward_limit` | boolean | false for `failed` and `daily_limit` |
| `started_at`, `finished_at` | timestamptz | |
| `preferences` | jsonb | snapshot of `job_preferences` used |
| `terms` | jsonb | the search terms (skill names, titles, field); no personal identifiers |
| `source_status` | jsonb | `{ "<source>": "ok" \| "<FAILURE_CODE>" }` |
| `candidates_found`, `reviewed`, `kept`, `rejected`, `rounds` | integer | ≥ 0 |
| `ai_review` | text | `complete`, `partial`, `unavailable` |
| `model` | text null | the review model |

Index `(user_id, started_at desc)`. Never stores profile text, posting text or AI answers.

**States**: `running` → `success` \| `partial` \| `no_results` \| `failed`. A `running` row older than 2 minutes is treated as `failed` when read (the request died). A refusal over the daily limit is recorded as `daily_limit` and doesn't count.

**Daily limit** (FR-011): rows today (UTC) with `counts_toward_limit = true`, at most 5, checked under `pg_advisory_xact_lock` on the user id, as in 003 research §R9.

## `found_jobs`

| Column | Type | Rules |
|--------|------|-------|
| `id` | uuid PK | |
| `user_id` | uuid | owner |
| `search_id` | uuid | FK `(search_id, user_id)` → `job_searches (id, user_id)` on delete cascade |
| `rank` | integer | 1 = best |
| `source` | text | `greenhouse`, `lever`, `remoteok`, `arbeitnow` |
| `external_id` | text | the source's id |
| `title` | text | 1–300 |
| `company` | text | 1–200 |
| `location` | text null | ≤ 200 |
| `remote` | boolean | |
| `role_kind` | text null | as in `job_preferences.role_kinds` |
| `posted_at` | timestamptz | |
| `url` | text | `https://` only, ≤ 2,000 |
| `description` | text | plain text, 1–20,000 |
| `code_score` | integer | 0–100 |
| `fit` | integer null | 1–8; null when not reviewed |
| `match_level` | integer | 0–100 (research §R6) |
| `matches` | jsonb | `[{ "kind": "skill" \| "experience" \| "project" \| "education", "id": "<uuid>", "label": "<profile name at search time>" }]` |
| `gaps` | jsonb | up to 4 strings, each ≤ 120 |
| `reason` | text null | ≤ 300 |
| `reviewed` | boolean | false when the AI review was unavailable |

Index `(user_id, search_id, rank)`. When a search finishes, the user's found jobs from earlier searches are deleted (FR-018), so only the latest search's jobs exist.

## `job_postings` (shared cache)

| Column | Type | Rules |
|--------|------|-------|
| `id` | uuid PK | |
| `source` | text | as above |
| `board` | text null | company token for Greenhouse and Lever |
| `external_id` | text | unique with `source` |
| `dedupe_key` | text | research §R4 |
| `title`, `company`, `location`, `remote`, `role_kind`, `posted_at`, `url`, `description` | | as in `found_jobs` |
| `fetched_at` | timestamptz | last time a fetch returned it |

Unique `(source, external_id)`; index `(posted_at desc)`. RLS enabled with **no policies**, so the anon and authenticated roles can't read or write it; only `adminDb` (server) does. Rows older than 30 days by `posted_at`, or missing from their source's latest successful fetch, are deleted during refresh.

## `job_source_state`

| Column | Type | Rules |
|--------|------|-------|
| `source` | text | part of PK |
| `board` | text | part of PK; `''` for Remote OK and Arbeitnow |
| `last_success_at` | timestamptz null | |
| `last_attempt_at` | timestamptz null | |
| `last_status` | text null | `ok` or a failure code |
| `robots_host` | text | |
| `robots_body` | text null | ≤ 500 KB |
| `robots_status` | text null | `ok`, `unavailable` (4xx), `unreachable` (5xx or network) |
| `robots_fetched_at` | timestamptz null | cache for 24 h |

RLS enabled, no policies (server only).

## `tailored_resumes` (003) additions

| Column | Type | Rules |
|--------|------|-------|
| `source_job_title` | text null | ≤ 300 |
| `source_job_company` | text null | ≤ 200 |
| `source_job_url` | text null | `https://` only |
| `source_name` | text null | as `found_jobs.source` |

All four are null or all four are set (check constraint). A snapshot, not a foreign key, because found jobs are replaced by the next search (research §R8). 003's spec and data model are updated first (Constitution VII).

## `discarded_jobs` *(added 2026-11-16, FR-030)*

| Column | Type | Rules |
|--------|------|-------|
| `id` | uuid pk | |
| `user_id` | uuid | default `auth.uid()`, references `users` on delete cascade |
| `source` | text | one of the four sources |
| `external_id` | text | 1–200; unique per user with `source` |
| `dedupe_key` | text | 1–600; `lib/jobs/dedupe.ts`, so the job's copy on another source stays hidden too |
| `title`, `company`, `location`, `remote`, `posted_at`, `url` | | as `found_jobs`; `url` `https://` only |
| `discarded_at` | timestamptz | default `now()` |

RLS: the owner selects, inserts and deletes their own rows; no update. Rows whose `posted_at` is over 30 days old are deleted when the user discards a job or opens "Discarded jobs" (a search can't return those postings anyway), so there is no scheduled job.

**Jobs with a saved resume (FR-029)** need no table: a search and the job list leave out found jobs whose link equals a saved `tailored_resumes.source_job_url` of the same user. Deleting the resume lists the job again.

## Failure codes

Per source (`source_status`): `ROBOTS_DISALLOWED`, `UNREACHABLE` (network or 5xx), `TIMEOUT`, `BAD_RESPONSE` (not JSON or failed the Zod schema), `TOO_LARGE`, `RATE_LIMITED` (429).

Per search action ([contracts/job-actions.md](./contracts/job-actions.md)): `PROFILE_INCOMPLETE`, `SEARCH_RUNNING`, `DAILY_LIMIT`, `ALL_SOURCES_FAILED`, `NOT_FOUND`, `DESCRIPTION_UNUSABLE`, `INVALID_PREFERENCES`, `UNKNOWN`.
