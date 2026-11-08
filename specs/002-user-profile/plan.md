# Implementation Plan: User Profile

**Branch**: `002-profile` | **Date**: 2026-11-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-user-profile/spec.md` (with 5 clarifications from 2026-11-02), plus the team guide "Mahoraga: building the profile feature" (2026-10-30).

## Summary

A signed-in user builds the profile their resumes will come from: contact details, experience, education, projects, skills and transcript. New users are walked through those six steps on `/setup`, can skip everything after contact details, and are returned to the step they reached on every sign-in until they finish. Everything is editable later on `/profile`. Typing is auto-saved as drafts, and a draft only becomes a real entry once it is valid and saved. Every entry and every accomplishment has a permanent UUID, so later resume features can cite it.

Approach: nine new Drizzle tables with RLS on each, and composite foreign keys so a child row can't point at another user's parent. Every read and write goes through Server Actions that resolve the user from the session, parse input with Zod, and run inside `withRls`. Transcripts are uploaded to one route handler (4 MB limit). It extracts text with `unpdf` and reads courses with a deterministic parser, with no AI, so the student's personal details never leave the parser. Courses are saved only after the user reviews them. Feature 001's post-sign-in routing switches from "first sign-in" to "setup complete", with its spec updated first.

## Technical Context

**Language/Version**: TypeScript 5 (strict), React 19.3, Next.js 16.4.3 (App Router, `cacheComponents`, `proxy.ts`)

**Primary Dependencies**: existing (`@supabase/ssr`, `drizzle-orm`, `postgres`, `zod`, `lucide-react`, Tailwind v4) plus **`unpdf@1.9.1`** for PDF text ([research.md §R11](./research.md))

**Storage**: Supabase Postgres (free tier): `profiles`, `experience_entries`, `education_entries`, `project_entries`, `accomplishments`, `skills`, `project_skills`, `transcript_courses`, `profile_drafts`, all with RLS ([data-model.md](./data-model.md)). No file storage: uploads are processed in memory

**Testing**: Vitest unit and integration (local Supabase), Playwright e2e, GitHub Actions on PRs into `dev`. All unchanged from 001

**Target Platform**: Web on Vercel (free tier); evergreen desktop and mobile browsers

**Project Type**: Web application (single Next.js project)

**Performance Goals**: Contact step under 1 minute (SC-001). Auto-save within 3 s of a pause (FR-012c), with a 1.5 s debounce. Transcript read in under 10 s (handler timeout) and a 20-course review in under 3 minutes (SC-009)

**Constraints**: Zero cost; RLS on every table; no AI calls; no file kept after reading; request body ≤ 4.5 MB on Vercel, so uploads ≤ 4 MB; design tokens only; WCAG AA, including keyboard-only reordering

**Environment variables**: none new

**Scale/Scope**: under 1,000 users; per user ≤ 50 entries per section, ≤ 30 accomplishments per entry, ≤ 200 skills, ≤ 300 courses; 7 setup and profile pages plus one entry-form page

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (see bottom).*

| # | Principle | Status | How this plan complies |
|---|-----------|--------|------------------------|
| I | Truthful Output | ✅ | No resume content is generated here. The profile is built for it: permanent UUIDs on every entry and accomplishment, never renumbered or reused (§R2), and dates, GPA and credits stored as typed values (FR-023) so a later feature can check a bullet's numbers against its sources. |
| II | Zero Cost | ✅ | Supabase and Vercel free tiers only. No AI or OCR service. The upload limit (4 MB) is set below Vercel's free request limit (§R4). |
| III | Type Safety | ✅ | Strict TypeScript. Zod parses every action input, the drafts (lenient schema), the upload form, the PDF magic bytes and the upload response (§R7). |
| IV | Provider Independence | N/A | No AI calls. Transcript reading is deterministic (§R5). |
| V | Security & Privacy | ✅ | RLS with four policies on all nine tables, plus composite parent keys (§R1). Every query runs through `withRls`. The only `adminDb` write is `markProfileSetupComplete`, scoped to the session's user ID. The uploaded file and its text are never stored or logged, and only course rows leave the parser. No contact details go to AI (there is none). Fixtures are fake and use `.test` addresses. |
| VI | Responsible Scraping | N/A | — |
| VII | Spec First | ✅ | spec.md is clarified. The upload limit was corrected in the spec during research (§R4). The 001 spec is updated before the routing code changes (§R6). |
| VIII | Branching | ✅ | `002-profile`, created from `dev` at `1436c21`. PR into `dev`, reviewed by the other team member. |
| IX | Automated Testing | ✅ | Tests are written before the code for every acceptance scenario ([quickstart.md §5](./quickstart.md)). The RLS suite covers every table and operation. |
| X | Simplicity | ✅ (justified) | One new dependency (`unpdf`, §R11). No drag-and-drop or phone library (§R7, §R8). Extra structure is listed under Complexity Tracking. |
| XI | Design Consistency | ✅ | White pages, existing tokens and components. The four new shared components (`TextArea`, `Select`, `Checkbox`, `Stepper`) use tokens only and are covered by the token-guard test. The wheel is the only loading indicator. |

**Gate result: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/002-user-profile/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── checklists/requirements.md
├── contracts/
│   ├── routes.md              # pages, setup steps, routing change
│   ├── profile-actions.md     # Server Actions and error codes
│   └── transcript-import.md   # upload route handler, parser, review UI
└── tasks.md                   # /speckit-tasks
```

### Source Code (repository root)

```text
app/
├── (app)/setup/page.tsx                 # redirect to the step reached (replaces placeholder)
├── (app)/setup/[step]/page.tsx          # contact | experience | education | projects | skills | transcript
├── (app)/profile/page.tsx               # all sections
├── (app)/profile/[kind]/[id]/page.tsx   # one entry form (id = "new" or uuid)
├── (app)/dashboard/page.tsx             # + setup reminder
├── api/profile/transcript/route.ts      # POST: read courses from a PDF
└── actions/profile.ts                   # Server Actions (contracts/profile-actions.md)

components/ui/                           # + TextArea, Select, Checkbox, Stepper
components/profile/                      # ContactForm, ExperienceForm, EducationForm, ProjectForm,
                                         # SkillsEditor, CourseForm, TranscriptReview, EntryList,
                                         # ReorderButtons, DeleteConfirm, DraftStatus, useDraft.ts
components/auth/TopNav.tsx               # + Profile link

db/
├── schema.ts                            # + 9 tables with pgPolicy and .enableRLS()
└── queries/{profile,entries,skills,transcript,drafts}.ts, users.ts (+ markProfileSetupComplete)

lib/
├── auth/routing.ts                      # postSignInDestination(setupComplete)
└── profile/{schemas,messages,setup-steps,skill-key,phone,urls,transcript-parse}.ts

supabase/migrations/                     # generated by drizzle-kit

tests/
├── unit/        profile-schemas, setup-steps, routing (updated), transcript-parse
├── integration/ profile-rls, entries, skills, drafts, setup-progress, transcript-import
├── e2e/         profile-contact, profile-setup, profile-drafts, profile-experience,
│                profile-education, profile-projects, profile-skills, profile-transcript;
│                global-setup marks the returning test account's setup complete
├── fixtures/transcripts/                # fake PDFs + expected JSON
└── helpers/pdf.ts                       # writes minimal text PDFs for fixtures
```

**Structure Decision**: The same single Next.js project as 001. Profile code mirrors the auth layout: `app/actions/profile.ts`, `db/queries/*`, `lib/profile/*`, `components/profile/*`. Shared form pieces are reused by both `/setup/[step]` and `/profile`, so each section is written once.

## Build order

1. **Spec sync for 001** (Principle VII): update the 001 spec and data-model routing text, then the routing unit test, then `postSignInDestination` and its callers, then the e2e global setup for the returning test account.
2. **Data layer**: schema for the nine tables, migration, and the RLS integration suite written first (`profile-rls.int.test.ts`).
3. **Shared UI**: `TextArea`, `Select`, `Checkbox`, `Stepper`, the TopNav link, and `useDraft` with `DraftStatus`.
4. **Per user story, in priority order**: US1 contact, then US2 setup flow, resume and drafts, US3 experience, US4 education, US5 projects, US6 skills, and US7 transcript. For each: write the failing unit, integration and e2e tests, then implement until they pass.
5. **Final pass**: the full test suite, the quickstart walkthrough, and the token guard.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Composite foreign keys `(parent_id, user_id)` on child tables | Guarantees in the database that a child can't point at another user's parent (Principle V) | Plain `parent_id` FK: correct RLS still allows inserting a link to a foreign parent ID if the policy only checks the child's `user_id` |
| Separate `profile_drafts` table | Drafts must survive closing the tab without becoming entries (FR-012c) | Partial rows in the entry tables: break the constraints and expose half-finished data to later features; `localStorage`: lost across devices |
| Route handler for the upload, alongside Server Actions | Keeps a 4 MB limit on one endpoint (§R4) | Raising `serverActions.bodySizeLimit`: applies to every action in the app |
| A new privileged operation, `markProfileSetupComplete` (adminDb) | `users` has no update policy, by design in 001 | An update policy on `users`: would let a user flip their own `password_set` and `email_verified`, breaking 001's takeover rules |
| Deterministic transcript parser instead of AI | No personal identifiers to AI (V), zero cost (II), no AI interface yet (IV) | AI extraction: needs reliable redaction and the shared interface; deferred, and can slot in behind the same review flow |

## Post-Design Constitution Re-check

After data-model.md and the contracts:

- **RLS**: all nine tables have RLS with policies for every operation, and the policies come from the Drizzle schema, so the migration can't leave them out. Child rows are also protected by composite keys.
- **Privileged access**: the one `adminDb` write takes a user ID only from `getCurrentUser()`.
- **Uploads**: the upload path stores nothing, and returns only parsed course rows, validated by Zod.
- **Spec sync**: the spec's upload limit now matches the plan (4 MB), and the routing change is ordered after the 001 spec update.
- **Dependencies**: one new one, justified and pinned to a release more than two weeks old.

**PASS**.
