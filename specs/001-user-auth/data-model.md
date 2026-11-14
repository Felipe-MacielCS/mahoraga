# Data Model: User Authentication

Supabase manages `auth.users` (User Account core), `auth.identities` (Sign-in Method), `auth.sessions` and `auth.refresh_tokens` (Session), and the recovery tokens (Password Reset Request). This feature adds two tables in `public`, defined in Drizzle (`db/schema.ts`) and migrated by `drizzle-kit` into `supabase/migrations`.

## `public.users` (one row per `auth.users` row)

| Column | Drizzle type | Rules |
|--------|--------------|-------|
| `id` | `uuid().primaryKey()` | `.references(() => authUsers.id, { onDelete: 'cascade' })` (`authUsers` from `drizzle-orm/supabase`) |
| `profile_setup_complete` | `boolean().notNull().default(false)` | Requested flag. **Drives FR-019/FR-020** (changed by feature 002). This feature never sets it to true; feature 002 sets it with `markProfileSetupComplete` (see note) |
| `first_signed_in_at` | `timestamp({ withTimezone: true })` nullable | Set once, on the first completed sign-in. Null means the next sign-in is the first. Still recorded, but no longer used for routing (changed by feature 002) |
| `password_set` | `boolean().notNull().default(false)` | True after an email/password sign-up. False after a Google takeover |
| `email_verified` | `boolean().notNull().default(false)` | True after a successful password-reset link |
| `password_reset_until` | `timestamp({ withTimezone: true })` nullable | Open reset window. Set to now + 15 minutes by `/auth/confirm`; cleared when the new password is saved. `setNewPassword` refuses unless it is in the future, so a normal session can never set a password (FR-017) |
| `created_at` | `timestamp({ withTimezone: true }).notNull().defaultNow()` | |

No email column: the email lives in `auth.users` only. This avoids keeping two copies in sync and spreading personal identifiers around (Principle V).

**Note on `profile_setup_complete`** *(updated by feature 002)*: post-sign-in routing now uses this flag. Until it is true, every sign-in goes to `/setup`, which resumes the step the user reached; after that, sign-ins go to `/dashboard`. The spec's FR-019, FR-020, SC-004 and the "first sign-in abandoned" edge case were changed first, as this note required. The flag is set only by feature 002's `markProfileSetupComplete(userId)` in `db/queries/users.ts`, a named `adminDb` operation scoped to the session's user ID, because `users` has no update policy (specs/002-user-profile/research.md §R6). `first_signed_in_at` is still recorded by `claimFirstSignIn`. *Before feature 002, routing used `first_signed_in_at`, and a user who abandoned setup landed on the dashboard next time.*

**RLS** (declared with `pgPolicy` in the schema, `.enableRLS()`):
- `users_select_own`: `for select to authenticatedRole using (id = (select auth.uid()))`.
- No insert, update or delete policies. Rows are created by a trigger and changed only through `adminDb` in `db/queries/users.ts`.

**Creation**: a custom migration (`drizzle-kit generate --custom`) adds an `after insert on auth.users` trigger function (`security definer`, `set search_path = ''`) that inserts the `public.users` row.

### Server operations (`db/queries/users.ts`)

| Function | Connection | Effect |
|----------|------------|--------|
| `getAuthFlags(accessToken)` | `withRls` | Reads own `password_set`, `email_verified`, `first_signed_in_at`, `password_reset_until` |
| `claimFirstSignIn(userId)` | `adminDb` | `update … set first_signed_in_at = now() where id = $1 and first_signed_in_at is null returning id`. Returns true when a row came back |
| `markPasswordSet(userId)` | `adminDb` | `password_set = true` |
| `startPasswordReset(userId)` | `adminDb` | `email_verified = true, password_reset_until = now() + 15 min`. Called only by `/auth/confirm` after `verifyOtp` succeeds. Users can't reach it, so they can't self-verify (and block a takeover) or open a reset window themselves |
| `consumePasswordReset(userId)` | `adminDb` | `update … set password_reset_until = null where id = $1 and password_reset_until > now() returning id`. True only if a window was open: atomic and single-use |
| `completeTakeover(userId)` | `adminDb` | `password_set = false` |
| `hasPasswordByEmail(email)` | `adminDb` | Joins `auth.users` on the normalized email and returns `password_set`. Used by `requestReset` to skip Google-only accounts (FR-017) without revealing anything to the caller |

`withRls(accessToken, fn)` opens a transaction that does `set_config('request.jwt.claims', <verified claims>, true)` and `set local role authenticated`, runs `fn(tx)`, and resets. The claims come from `supabase.auth.getClaims()` (signature verified), never from client input.

### State transitions

```text
          sign up (email)                         reset link used
(none) ───────────────▶ password_set=T, verified=F ───────────────▶ password_set=T, verified=T
   │                           │                                          │
   │ Google sign-in            │ Google sign-in (TAKEOVER:                │ Google sign-in
   ▼                           ▼  password replaced, other sessions end)  ▼ (LINK, password kept)
password_set=F           password_set=F, verified=F                password_set=T, verified=T
```

`first_signed_in_at`: null → timestamp on the first sign-in. It never resets, including after a takeover.

## `public.auth_rate_limits`

| Column | Drizzle type | Rules |
|--------|--------------|-------|
| `key` | `text().primaryKey()` | `signin:<normalized email>` or `reset:<normalized email>` |
| `window_start` | `timestamp({ withTimezone: true }).notNull()` | |
| `count` | `integer().notNull()` | |

- **RLS**: `.enableRLS()` with **no policies**, so `anon` and `authenticated` get nothing.
- `hitRateLimit(key, max, windowSeconds)` (`adminDb`): a single upsert that resets an expired window and increments the count. Returns whether `count <= max`. A successful sign-in deletes its `signin:` key.

## Validation (Zod, `lib/auth/schemas.ts`)

- `email`: trim, lowercase, email format (FR-004).
- `password`: 8–72 characters (FR-003).
- `/auth/callback` params: `code`, or `error` / `error_description`.
- `/auth/confirm` params: `token_hash`, `type: 'recovery'`.
- `lib/env.ts`: all six env vars. Public and server schemas are split so server values can't be imported into client bundles.
