# Quickstart: Validate the User Profile

## 1. Prerequisites

The same as feature 001 ([../001-user-auth/quickstart.md](../001-user-auth/quickstart.md) §1): Node 24, Docker Desktop running, `.env.local` filled from `npx supabase status`. This feature adds no environment variables.

## 2. Run locally

```bash
npm install                 # adds unpdf
npx supabase start          # applies supabase/migrations, including the profile tables
npm run db:reset            # only after pulling new migrations; wipes local data
npm run dev                 # http://localhost:3000
```

After changing `db/schema.ts`: `npm run db:generate`, then `npm run db:reset`. Never run `drizzle-kit migrate`.

Browse the new tables in Supabase Studio at http://127.0.0.1:54323. Each one should show **RLS enabled** with four policies.

## 3. Manual walkthrough

1. Create an account with a fake address (for example `you+1@example.test`). You land on `/setup/contact` with the email pre-filled.
2. Type a full name and wait two seconds: "Saved" appears. Close the tab, sign in again: you're back on `/setup/contact` with the name filled in (US2-3, US2-7, US2-8).
3. Enter `linkedin.com/in/example`, press **Next**: you're on Experience, and the link is saved as `https://linkedin.com/in/example`.
4. Skip Experience, add one school with an expected graduation date in the future, skip Projects and Skills.
5. On Transcript, upload `tests/fixtures/transcripts/columns.pdf`: the review table appears, nothing is saved yet. Fix one row, untick one, press **Add courses**.
6. Press **Finish**: you're on the dashboard. Sign out and in again: you go to the dashboard (US2-4).
7. Open **Profile** in the top bar: every section shows what you saved. Move a project up and down with the keyboard only (Tab to "Move up", Enter).
8. In a second browser, sign up as another fake user and open `/profile/experience/<an id from the first user>`: you see "Not found" (FR-025).

## 4. Automated checks (same as CI)

```bash
npm run typecheck && npm run lint
npm test                    # Vitest unit + integration (needs the local stack)
npm run test:e2e            # stop `npm run dev` first; Playwright starts its own server
```

Expected: all green, including every feature 001 suite after the routing change.

## 5. Acceptance traceability

| Scenario | Test |
|----------|------|
| US1-1…6 contact details | unit `profile-contact.test.ts` (email, phone, links); e2e `profile-contact.spec.ts` |
| US2-1…6 skip, resume, routing, profile page | unit `routing.test.ts` (updated), `setup-steps.test.ts`; integration `setup-progress.int.test.ts`; e2e `profile-setup.spec.ts` |
| US2-7…9 drafts and leave warning | integration `drafts.int.test.ts`; e2e `profile-drafts.spec.ts` |
| US3-1…6 experience | unit `profile-experience.test.ts` (dates, accomplishments); integration `entries.int.test.ts` (IDs stable, ordering); e2e `profile-experience.spec.ts` |
| US4-1…5 education | unit `profile-education.test.ts` (GPA); integration `entries.int.test.ts` (ordering, course cascade); e2e `profile-education.spec.ts` |
| US5-1…6 projects and linked skills | unit `profile-project.test.ts`, `skill-key.test.ts`; integration `skills.int.test.ts` (resolve, de-duplicate, reorder); e2e `profile-projects.spec.ts` (reorder by keyboard) |
| US6-1…4 skills | unit `skill-key.test.ts`; integration `skills.int.test.ts`; e2e `profile-skills.spec.ts` |
| US7-1…7 transcript | unit `transcript-parse.test.ts` (fixtures, SC-009), `profile-course.test.ts`; integration `transcript-import.int.test.ts` (import errors, nothing stored); e2e `profile-transcript.spec.ts` |
| FR-020…022 permanent IDs (SC-003) | integration `entries.int.test.ts` |
| FR-024, FR-025 own data only (SC-004) | integration `profile-rls.int.test.ts`: every table, cross-user select, insert, update, delete, and composite-key refusal |
| FR-026 no contact details to AI | not applicable yet: this feature makes no AI calls ([research.md §R5](./research.md)) |
| Design tokens only | unit `token-guard.test.ts` (existing, covers the new components) |
