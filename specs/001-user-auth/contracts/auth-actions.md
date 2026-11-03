# Contract: Auth Server Actions and Route Handlers

Data-layer calls refer to `db/queries/users.ts` (data-model.md). All actions live in `app/actions/auth.ts` (`'use server'`). Each one parses its `FormData` with Zod (`lib/auth/schemas.ts`) and returns `ActionResult` or calls `redirect()`. Errors are codes, and the UI maps each code to one fixed message.

```ts
type ActionResult =
  | { ok: true }
  | { ok: false; code: ErrorCode; field?: 'email' | 'password' };

type ErrorCode =
  | 'INVALID_EMAIL' | 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG'
  | 'EMAIL_IN_USE'            // FR-011a, US1-2
  | 'INVALID_CREDENTIALS'     // FR-005: same for unknown email and wrong password
  | 'RATE_LIMITED'            // FR-008
  | 'LINK_INVALID'            // expired or used reset link
  | 'UNKNOWN';
```

| Action | Input | Success | Failure codes |
|--------|-------|---------|---------------|
| `signUp` | email, password | create the user (Supabase `signUp`), `markPasswordSet` (adminDb), `claimFirstSignIn(userId)` → `redirect('/setup')` | `INVALID_EMAIL`, `PASSWORD_TOO_SHORT/LONG` (with `field`), `EMAIL_IN_USE` (`"An account already uses this email. Sign in, continue with Google, or reset your password."`) |
| `signIn` | email, password | `hitRateLimit('signin:'+email, 5, 15 min)` check, then `signInWithPassword`; on success clear the limit key, then `claimFirstSignIn(userId)` → `redirect('/setup' \| '/dashboard')` | `INVALID_CREDENTIALS` (`"Email or password is incorrect."`), `RATE_LIMITED` (`"Too many attempts. Try again in 15 minutes or reset your password."`) |
| `signInWithGoogle` | — | `signInWithOAuth({ provider: 'google', redirectTo: <origin>/auth/callback })` → redirect to Google | `UNKNOWN` → `/?notice=google_unavailable` |
| `signOut` | — | `signOut({ scope: 'local' })` → `redirect('/')` (FR-024) | none (always redirects) |
| `requestReset` | email | if `hitRateLimit('reset:'+email, 3, 1 hour)` passes **and** the account has `password_set = true`, call `resetPasswordForEmail`. **Always** returns `{ ok: true }`, and the UI shows `"If an account uses this email, a reset link is on its way. It can take a few minutes; you can request another if it does not arrive."` (FR-014, FR-017) | `INVALID_EMAIL` for malformed input only. A send failure is logged on the server (`console.error` with the error code, never the email address) and still returns `{ ok: true }` (FR-014) |
| `setNewPassword` | password | requires a session **and** an open reset window: `consumePasswordReset(userId)` must return true (set by `/auth/confirm`, valid 15 minutes, single-use). Being signed in alone is not enough (FR-017). Then `updateUser({ password })`, then `signOut({ scope: 'others' })` (FR-016), then `claimFirstSignIn(userId)` → redirect to `/setup` or `/dashboard` | `PASSWORD_TOO_SHORT/LONG`, `LINK_INVALID` |

## Route handlers

### `GET /auth/callback` (Google return)

1. Parse `{ code } | { error, error_description }`. If there's an error (user cancelled or denied) → `/?notice=google_cancelled` (FR-007).
2. `exchangeCodeForSession(code)`. On failure → `/?notice=google_unavailable`.
3. Read the user's flags with `getAuthFlags` (`withRls`). `decideGoogleCallback({ passwordSet, emailVerified })` returns `'takeover' | 'link' | 'none'`:
   - `takeover` (password set, not verified): `updateUser({ password: randomSecret() })` **on the new Google session**, then `signOut({ scope: 'others' })`, then `completeTakeover(id)` (FR-011, SC-007). Not the admin API: an admin password change ends every session, including the new Google one.
   - `link` (password set, verified): nothing to do; Supabase already linked the identity.
   - `none` (Google only): nothing to do.
4. `claimFirstSignIn(userId)` (records the timestamp), then read `profileSetupComplete` with `getAuthFlags` → redirect to `/dashboard` (true) or `/setup` (false). *(Changed by feature 002: was `/setup` only on the first sign-in.)*

### `GET /auth/confirm` (reset link)

1. Parse `{ token_hash, type: 'recovery' }`. Invalid → `/reset-password?error=link_invalid`.
2. `verifyOtp({ token_hash, type: 'recovery' })`. On failure (expired or already used) → `/reset-password?error=link_invalid` (US5-4).
3. `startPasswordReset(user.id)` (adminDb): marks the email verified (inbox proven) and opens a 15-minute reset window → redirect to `/reset-password/new`.

## Pure functions (unit-tested)

- `normalizeEmail(raw): string` (trim, lowercase).
- `postSignInDestination(setupComplete: boolean): '/setup' | '/dashboard'`. *(Changed by feature 002: was `firstSignIn`.)*
- `decideGoogleCallback(a: { passwordSet: boolean; emailVerified: boolean }): 'takeover' | 'link' | 'none'`.
- `isPublicPath(pathname: string): boolean`.
