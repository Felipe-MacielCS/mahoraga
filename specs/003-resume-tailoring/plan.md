# Implementation Plan: Resume Tailoring

**Branch**: `003-resume-tailoring` | **Date**: 2026-11-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-resume-tailoring/spec.md` (with 4 clarifications from 2026-11-08), plus a generic ATS-resume method adapted into the system prompt ([contracts/tailor-prompt.md](./contracts/tailor-prompt.md)).

## Summary

A signed-in user with a finished profile pastes a job description and gets a one-page, ATS-friendly resume built only from their profile, with a report of what the job asks for that the profile doesn't show. They can save it under the company and job title, come back to it, download it as a PDF, and regenerate it when their profile changes.

Approach: the server turns the profile into compact JSON with short references and no contact details, and sends it with the job description through one shared AI interface (Groq free tier by default, a fake adapter in tests). The model chooses content and writes bullets; it never writes headings, dates, skills or course titles, which the app prints from the profile. A pure verifier rejects any bullet that cites no source, mixes entries, or contains a number or date its sources don't have. Rejected bullets get one retry and are then dropped. The server renders the PDF with `@react-pdf/renderer`, trims the least relevant content until it fits one page, and stores the result. Only the server writes resumes and generation records (RLS gives users select and delete only), and stored fingerprints of every item shown let each view and download detect profile changes.

## Technical Context

**Language/Version**: TypeScript 5 (strict), React 19.3, Next.js 16.4.3 (App Router, `cacheComponents`, `proxy.ts`)

**Primary Dependencies**: existing (`@supabase/ssr`, `drizzle-orm`, `postgres`, `zod` 4, `unpdf`, `lucide-react`, Tailwind v4) plus **`@react-pdf/renderer@4.9.0`** and the Liberation Sans font files ([research.md §R6, §R11](./research.md))

**AI**: Groq free tier via an OpenAI-compatible `fetch` adapter with strict JSON-schema output; model from env (default `openai/gpt-oss-120b`). The Gemini free tier is not used because its terms forbid personal information ([research.md §R1](./research.md))

**Storage**: Supabase Postgres (free tier): new `tailored_resumes` and `generation_events` tables; `profile_drafts` gains the `tailor` form key ([data-model.md](./data-model.md)). No file storage: PDFs are rendered on request

**Testing**: Vitest unit and integration (local Supabase), Playwright e2e, GitHub Actions on PRs into `dev`, all with `AI_PROVIDER=fake`. A manual prompt evaluation script runs against the real provider (§R5)

**Target Platform**: Web on Vercel (free tier); evergreen desktop and mobile browsers

**Project Type**: Web application (single Next.js project)

**Performance Goals**: 90% of resumes shown within 30 s (SC-003); 45 s per AI call, 60 s total budget, `maxDuration = 60` on the tailoring page (§R9); paste to downloaded PDF under 2 minutes (SC-008)

**Constraints**: Zero cost; no contact details or IDs sent to the AI; users cannot write resume rows; 20 generations per user per day; one request ≈ 6,000–10,000 tokens, which must fit the model's free tokens-per-minute limit (§R1, §R5); design tokens only; WCAG AA

**Environment variables**: `AI_PROVIDER` (`groq` | `fake`), `AI_MODEL`, `AI_API_KEY`, all server-only in `lib/env.server.ts`

**Scale/Scope**: under 1,000 users; per user ≤ 100 saved resumes + 1 unsaved, ≤ 20 generations a day; 3 new pages, 1 PDF route, 6 Server Actions

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (see bottom).*

| # | Principle | Status | How this plan complies |
|---|-----------|--------|------------------------|
| I | Truthful Output | ✅ | Headings, dates, GPA, skills and course titles are printed from the profile, never by the model (§R4). Every bullet and summary sentence is checked in code for sources, single entry and numbers before it is shown; failures get one retry and are then dropped (§R4). Users can't write resume rows, so unverified content can't be stored (§R7). Every view and download re-checks that each item shown still exists and is unchanged (§R8). |
| II | Zero Cost | ✅ | Groq free tier, Supabase and Vercel free tiers. Daily limit per user, a time budget per request, and `429` becomes "try again later" with no paid fallback (§R9). Prompt evaluation runs by hand, not in CI. |
| III | Type Safety | ✅ | Strict TypeScript. Zod parses the model's response (and its JSON schema is generated from the same Zod schema), every action input, the env vars, and the stored resume JSON when it is read back. |
| IV | Provider Independence | ✅ | One interface in `lib/ai/`; provider and model from env; feature code can't import provider SDKs or URLs (lint rule). Switching provider is configuration plus, at most, one adapter (§R2). |
| V | Security & Privacy | ✅ | The AI input has no name, email, phone, links, user ID or database IDs (§R3, unit-tested). RLS on both new tables: owner select and delete only; server-only writes take the user ID from the session (§R7). Generation records hold counts and codes only (§R9). Groq Zero Data Retention is turned on for the account. Fixtures are fake. |
| VI | Responsible Scraping | N/A | The job description is pasted; no scraping. |
| VII | Spec First | ✅ | The spec is clarified (4 answers). The `profile_drafts` change is recorded in 002's data model before the constraint changes. No behavior in this plan goes beyond the spec. |
| VIII | Branching | ✅ | `003-resume-tailoring`, created from `dev` at `105ea5c`. PR into `dev`, reviewed by the other team member. |
| IX | Automated Testing | ✅ | Tests first for every acceptance scenario, with the fake AI adapter scripting good and bad outputs ([quickstart.md §5](./quickstart.md)). |
| X | Simplicity | ✅ (justified) | One new dependency plus a font (§R11). No AI SDK. Extra structure is listed under Complexity Tracking. |
| XI | Design Consistency | ✅ | White pages, existing tokens and components, the wheel as the loading indicator during generation. The PDF is black on white as ATS rules require; gold is never used for text. |

**Gate result: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/003-resume-tailoring/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── checklists/requirements.md
├── contracts/
│   ├── routes.md            # pages, PDF route, navigation
│   ├── resume-actions.md    # Server Actions and error codes
│   ├── ai-interface.md      # shared AI interface, model input and output schema
│   └── tailor-prompt.md     # the system prompt (versioned)
└── tasks.md                 # /speckit-tasks
```

### Source Code (repository root)

```text
app/
├── (app)/resumes/page.tsx                 # saved list
├── (app)/resumes/new/page.tsx             # paste, generate, latest unsaved resume (maxDuration = 60)
├── (app)/resumes/[id]/page.tsx            # one saved resume
├── (app)/dashboard/page.tsx               # + "Tailor a resume" and "My resumes"
├── api/resumes/[id]/pdf/route.ts          # GET: PDF download
└── actions/resumes.ts                     # Server Actions (contracts/resume-actions.md)

components/resume/                         # JobDescriptionForm, ResumeView, BulletSource,
                                           # MatchReport, ResumeList, SaveResumeDialog, OutOfDateNotice
components/auth/TopNav.tsx                 # + Resumes link

db/
├── schema.ts                              # + tailored_resumes, generation_events; profile_drafts form key
└── queries/{resumes,generation-events}.ts # adminDb writes scoped to the session user; withRls reads
    queries/resume-profile.ts             # loads the whole profile for a resume (withRls)

lib/
├── ai/{types,index,openai-compatible,strict-schema,fake}.ts
├── env.server.ts                          # + AI_PROVIDER, AI_MODEL, AI_API_KEY
└── resume/
    ├── ai-input.ts        # profile → compact JSON with short refs, no contact data
    ├── prompt.ts          # system prompt + PROMPT_VERSION
    ├── output-schema.ts   # Zod schema of the model's answer
    ├── verify.ts          # truthfulness and style checks → reason codes
    ├── numbers.ts         # number and date token extraction
    ├── assemble.ts        # refs → resume model; section order, GPA, skills, courses rules
    ├── report.ts          # report groups; "not checked" categories
    ├── fit.ts             # render, count pages, trim to one page
    ├── fingerprint.ts     # hashes of shown items; out-of-date check
    ├── generate.server.ts # the whole pipeline, with limit, budget and event recording
    ├── stored-schema.ts   # Zod for stored content and report
    ├── messages.ts  result.ts
    ├── pdf/ResumeDocument.tsx  layout.ts  fonts/LiberationSans-{Regular,Bold}.ttf
    └── file-name.ts

scripts/eval-tailor.ts                     # manual prompt evaluation (npm run eval:tailor)

tests/
├── unit/        ai-adapter, ai-boundary, ai-input, output-schema, verify, numbers, assemble, report,
│                fingerprint, fit, file-name
├── integration/ resumes-rls, generation-limit, generation-events, out-of-date, resume-limit
├── e2e/         resume-generate, resume-report, resume-pdf, resume-saved, resume-failures
└── fixtures/tailoring/                    # fake profiles, job descriptions, scripted model answers
```

**Structure Decision**: The same single Next.js project. Resume code mirrors the profile layout: `app/actions/resumes.ts`, `db/queries/*`, `lib/resume/*`, `components/resume/*`. Everything that decides what a resume may say (`verify`, `assemble`, `report`, `fit`) is pure and unit-tested without the database or the AI.

## Build order

1. **Spec sync** (Principle VII): add the `tailor` form key to 002's data model, then the constraint change and its migration.
2. **Data layer**: the two tables, the migration, and the RLS integration suite written first (`resumes-rls.int.test.ts`), including "no insert or update as the user".
3. **AI interface**: `lib/ai` types, fake adapter, OpenAI-compatible adapter, env vars, the lint rule; unit tests for error mapping with mocked `fetch`.
4. **Pipeline core (pure)**: `ai-input`, `output-schema`, `numbers`, `verify`, `assemble`, `report`, `fingerprint`, each with failing unit tests first.
5. **Per user story, in priority order**: US1 generate (pipeline, limit, events, unsaved resume, draft), then US2 report, US3 PDF and fitting, US4 save, list, rename, out of date, regenerate, delete. For each: write the failing integration and e2e tests, then implement until they pass.
6. **Final pass**: the full test suite, the quickstart walkthrough, the token guard, and one `npm run eval:tailor` run against Groq, with its rejection counts noted in the PR.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Server-only writes (`adminDb`) for `tailored_resumes` and `generation_events` | Users could otherwise insert made-up resumes or erase their usage through Supabase's REST API (§R7) | Owner insert and update policies like 002: bypass the truthfulness check and the daily limit |
| Short references instead of UUIDs in the AI input | Fewer tokens, reliable copying, no database IDs at the provider (§R3) | Raw UUIDs: about 4× the reference tokens, and a single mis-copied character becomes a false rejection |
| Rendering the PDF during generation to fit one page | The stored resume must be what the PDF shows (FR-016, SC-004) | Estimating height on screen: fonts and wrapping differ, so some downloads would spill onto page two |
| Content fingerprints for out-of-date detection | Exact, and works for course edits that don't touch `updated_at` (§R8) | `updated_at`: misses course edits; triggers on six tables: more to build and test |
| Fake AI adapter | CI runs every flow with scripted bad outputs, without a key, quota or cost (§R2) | Calling the real provider in CI: uses the free quota, and results vary between runs |

## Amendment 2026-11-13

After trying the feature, the spec gained the PDF preview (FR-024a), a classic ATS layout (FR-018 to FR-021a), filling the page with the user's own content (FR-016a, FR-025a), a tool-name check (FR-008a) and report links to the profile (FR-025b). Decisions: [research.md §R13–§R17](./research.md). New files: `lib/resume/terms.ts`, `lib/resume/fill.ts` (fill loop and page measurement, used by `fit.ts`), `components/resume/BulletSources.tsx`, `components/resume/ResumePdfPreview.tsx`. Constitution check unchanged: the fill loop adds only verified profile text (I), and the tool-name check tightens Principle I. Tasks T076–T091.

## Post-Design Constitution Re-check

After data-model.md and the contracts:

- **Truthfulness**: the output schema has no field for headings, dates, skill names or course titles, so the model can't change them; every text field it does write passes `verify` before storage, and every download passes the fingerprint check first.
- **RLS**: both new tables have RLS, with owner select and delete policies only; the integration suite proves a user can't insert or update through the user role.
- **Privileged access**: every `adminDb` write in `db/queries/resumes.ts` and `generation-events.ts` takes the user ID from `getCurrentUser()` only.
- **Privacy**: the AI input builder is the only path to the provider and is unit-tested against contact markers and UUIDs; generation events store counts and codes only.
- **Cost**: limit, budget and `429` handling keep usage on the free tier; the token estimate must be confirmed against the chosen model's limits before implementing (§R1).
- **Dependencies**: one new package and one font, justified and pinned to a release more than two weeks old.

**PASS**.
