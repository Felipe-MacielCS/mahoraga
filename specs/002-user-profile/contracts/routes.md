# Contract: Pages and Routing

Every page here lives under `app/(app)/`, so `proxy.ts` blocks signed-out visitors and `app/(app)/layout.tsx` re-checks the session behind `<Suspense>` (feature 001). Pages read data through `getCurrentUser()` and `withRls` inside that boundary.

## Pages

| Path | Shows | Notes |
|------|-------|-------|
| `/setup` | nothing; redirects | → `/setup/<profiles.setup_step>`, or `/dashboard` if setup is complete |
| `/setup/contact` | Stepper, contact form (US1) | Pre-fills `contact_email` from the sign-in email when there is no profile row and no draft (FR-003). "Next" saves and advances |
| `/setup/experience` | Stepper, experience list and form (US3) | "Skip", "Back", "Next" |
| `/setup/education` | Stepper, education list and form (US4) | |
| `/setup/projects` | Stepper, projects list with reorder, form (US5) | |
| `/setup/skills` | Stepper, skills list with reorder, add field (US6) | |
| `/setup/transcript` | Stepper, per-school course list, manual form, upload (US7) | Shows "Add a school first" when there's no education entry (US7-2). The last button is "Finish" |
| `/profile` | All six sections with their saved content and edit, delete and reorder controls (US2-5) | Reachable from the TopNav "Profile" link on every signed-in page (FR-013) |
| `/profile/<kind>/new`, `/profile/<kind>/<id>` | One entry form (`kind` = `experience`, `education`, `project`, `course`) | Unknown or foreign `id` → `notFound()` (FR-025) |
| `/dashboard` | Placeholder plus a "Finish setting up your profile" reminder linking to `/setup` while incomplete (spec edge case) | |

Visiting a step after the one reached is allowed only up to `setup_step`; a later step redirects to `/setup/<setup_step>`. Earlier steps are always open.

## Post-sign-in routing (changes feature 001)

`lib/auth/routing.ts`:

```ts
export function postSignInDestination(setupComplete: boolean): "/setup" | "/dashboard";
// false → "/setup", true → "/dashboard" (FR-012b)
```

Callers (`signUp`, `signIn`, `setNewPassword`, `GET /auth/callback`) read `profileSetupComplete` from `getAuthFlags` after the session exists. They still call `claimFirstSignIn`, which only records the timestamp now. `/` for a signed-in user still redirects to `/dashboard` (001 FR-021), and the dashboard reminder covers anyone who hasn't finished setup.

Before this code changes, `specs/001-user-auth/spec.md` (FR-019, FR-020 and the "First sign-in abandoned" edge case) and `specs/001-user-auth/data-model.md` (the note on `profile_setup_complete`) are updated to say that sign-ins go to profile setup until setup is complete (Principle VII).

## Navigation

`components/auth/TopNav.tsx` gains a "Profile" link (`/profile`) before the email and sign-out button. On `/setup/*` the Stepper shows the six steps, with the current one highlighted and skipped ones marked "Skipped".
