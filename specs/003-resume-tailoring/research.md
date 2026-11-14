# Research: Resume Tailoring

Decisions made while planning [spec.md](./spec.md). Each one gives the decision, why, and what was rejected. Earlier decisions still apply, in particular 001 §R4 (session checks with Cache Components), §R8 (test-first), §R9 (Drizzle with RLS), and 002 §R1 (owner column and policies), §R2 (permanent UUIDs) and §R3 (drafts).

## R1. AI provider and model (Principles II, IV, V)

- **Decision**: **Groq** free tier is the default provider, with a model that supports strict JSON-schema output (`openai/gpt-oss-120b` at the time of writing). The provider and model come from environment variables (R2), so changing them is a configuration change.
- **Rationale**:
  - The Gemini API terms for unpaid services say Google may use submitted content to improve its products, human reviewers may read it, and "Do not submit sensitive, confidential, or personal information to the Unpaid Services." A user's work history, schools and grades are personal information even without their name, so the Gemini free tier can't be used for this feature, even though the constitution lists it as an allowed service.
  - Groq states that it does not use API inputs or outputs for training, and every account can turn on Zero Data Retention in the console's Data Controls. The team turns it on for the project's account (quickstart §1).
  - Groq's strict structured-output mode constrains the model to the JSON schema, so far fewer responses fail validation (R4).
- **Limits to check**: Groq's free limits are per organization and per model (requests and tokens per minute and per day) and they change. Before implementing, read the limits for the chosen model at console.groq.com/settings/limits and confirm one request (R5 estimates about 6,000–10,000 tokens) fits the tokens-per-minute limit. If it doesn't, pick a model with a higher limit; nothing else changes. Task T000 records the numbers here, with the date they were checked.
- **Checked 2026-11-13 (free tier, organization limits)**: `openai/gpt-oss-120b`, `openai/gpt-oss-20b` and `qwen/qwen3.8-27b` each allow 30 requests per minute, 1,000 per day, **8,000 tokens per minute** and **200,000 tokens per day**. Consequences: one generation (about 6,000 to 10,000 tokens, more if the model spends tokens on reasoning) fits the per-minute limit only just, and a retry in the same minute can hit it and return "try again later"; the daily token limit is shared by every user of the key, so it covers roughly 20 to 30 generations a day in total. Fine for the team's testing; real users would need a larger quota or a per-user key, which is a decision for later (Principle II). T074 also records whether 90% of evaluation cases finish within 30 seconds (SC-003).
- **Alternatives rejected**: Gemini free tier (terms above); Gemini paid tier or any paid provider (Principle II); a self-hosted model (no free hosting with enough memory); calling two providers in a fallback chain (more code paths to test, and the second provider has the same quota problem).

## R2. One shared AI interface (Principle IV)

- **Decision**: All AI calls go through `lib/ai/`:
  - `lib/ai/types.ts`: one function shape, `generateJson({ name, system, user, schema, timeoutMs })`, returning a typed result or a failure code (`UNAVAILABLE`, `TIMEOUT`, `QUOTA`, `INVALID_OUTPUT`). See [contracts/ai-interface.md](./contracts/ai-interface.md).
  - `lib/ai/openai-compatible.ts`: one adapter using `fetch` against an OpenAI-compatible chat-completions endpoint, sending the Zod schema as `response_format: { type: "json_schema", strict: true }` (converted with Zod 4's built-in `z.toJSONSchema`, then simplified for strict mode by `lib/ai/strict-schema.ts`: every property listed in `required`, with optional values made nullable; `additionalProperties: false`; and the length and count keywords `maxLength`, `minLength`, `maxItems`, `minItems`, `minimum` and `maximum` removed, because strict modes often reject them). Zod still enforces every limit when the response is parsed. Groq, and most other providers, accept this format.
  - `lib/ai/fake.ts`: a deterministic adapter for tests that returns scripted responses, including deliberately bad ones.
  - `lib/ai/index.ts`: picks the adapter from `AI_PROVIDER` (`groq` | `fake`), with `AI_MODEL` and `AI_API_KEY` from `lib/env.server.ts`.
- **Rationale**: Feature code imports only `lib/ai`. Using plain `fetch` adds no dependency, and an ESLint `no-restricted-imports` rule keeps provider URLs and SDKs out of feature code. The fake adapter lets CI run every flow without a key, without cost, and with the bad outputs the verifier must catch.
- **Alternatives rejected**: the Vercel AI SDK or `groq-sdk` (a dependency for what one `fetch` call does, Principle X); a separate adapter per provider (Groq is OpenAI-compatible, so one adapter covers it and most future options).

## R3. What is sent to the AI (Principle V, FR-034)

- **Decision**: `lib/resume/ai-input.ts` builds the model input from the profile and includes only resume content: experience titles, organizations, role types and dates; project names, roles and dates; accomplishment texts; education schools, credentials, fields, dates, GPA and honors; transcript course titles and terms; skill names and categories. It **never** includes the name, contact email, phone, any link (contact links or project URLs), user ID or database IDs.
- **Short references**: each item gets a short reference (`x1` for experience, `p1` for projects, `a1` for accomplishments, `d1` for education, `c1` for courses, `s1` for skills) mapped back to UUIDs on the server.
- **Rationale**: Short references cost a few tokens instead of 36 characters each, and models copy them reliably; a UUID copied with one wrong character would just look like a fabrication. They also keep database IDs out of the provider's logs. The map lives only in the request.
- **Verify**: a unit test builds the input from a fake profile whose name, email, phone and links are unique marker strings and asserts none of them, and no UUID, appears in the serialized request (SC-006).

## R4. Model output and the truthfulness check (Principle I, FR-007 to FR-015)

- **Decision**: The model returns one JSON object ([contracts/ai-interface.md](./contracts/ai-interface.md) §Output): an `analysis` (company, job title, whether the job asks for GPA, requirements with category and evidence), the chosen `entries` with a relevance rank and `bullets` (each with `text` and `sources`), an optional `summary` (sentences with `sources`), `skills` and `courses` as ordered reference lists, and the `report` suggestions. The model never writes headings, dates, skill names or course titles: the app prints those from the profile (FR-010).
- `lib/resume/verify.ts` is a pure function run on every bullet and summary sentence before anything is shown. It returns one reason code per failure:

  | Code | Rule |
  |------|------|
  | `NO_SOURCE` | cites nothing |
  | `UNKNOWN_SOURCE` | cites a reference that isn't in this request's map (so it can't be another user's or a deleted entry) |
  | `MIXED_ENTRIES` | cites accomplishments from more than one entry, or from an entry other than the one it is listed under |
  | `NUMBER_NOT_IN_SOURCE` | contains a number, percentage, amount or date that doesn't appear in its cited accomplishments or their entry's fields |
  | `PRONOUN` | contains I, me, my, mine, we, our or us (FR-015) |
  | `VERB_REPEATED` | its first word is already the first word of two earlier bullets (FR-015) |
  | `TOO_LONG` | over 250 characters (about two lines) |
  | `TERM_NOT_IN_PROFILE` | names a tool or technology absent from its sources and the user's skills (added 2026-11-13, §R13) |

  Summary sentences get every check except `MIXED_ENTRIES`: a summary draws on the whole resume, so its sources may span entries, but each cited accomplishment must still exist, and every number must appear in the union of their sources (FR-014).

- **Numbers**: the checker pulls tokens out of the bullet (digit runs with `.` `,` `%` `$` `k` `m` attached, normalized so `1,000` equals `1000`, and the number words zero to twenty, hundred, thousand, million and dozen). Every token must appear among the tokens of the sources: the cited accomplishment texts plus the entry's start and end years, month names and GPA. Unknown references or invalid output never reach this step, because Zod parses the response first (Principle III).
- **Retry (FR-009)**: rejected bullets, with their reason codes, are sent back once in a single follow-up request asking for replacements. Replacements that fail again are left out. If no experience or project bullet survives, the generation fails with `GENERATION_REJECTED` and nothing is shown or saved.
- **Code over prompt**: rules that code can enforce are enforced in code, and the prompt only asks for them: the "not checked" requirement categories (FR-026: certification, license, work authorization, clearance, location), the GPA rule (FR-013), 4 to 8 courses (FR-012), skill grouping (FR-011) and section order (FR-020).
- **Alternatives rejected**: asking the model to self-check (it can't be trusted to check itself, and Principle I says code must check); comparing meaning with a second model call (costly, slow, and not deterministic); letting the model write entry headings (more to verify, more ways to be wrong).

## R5. Prompt (system prompt and input)

- **Decision**: The system prompt is a versioned constant in `lib/resume/prompt.ts` (`PROMPT_VERSION`), with its text kept in [contracts/tailor-prompt.md](./contracts/tailor-prompt.md). It is adapted from a generic ATS-resume method: the job analysis, selection, bullet-writing and "never" rules are kept, and layout, fonts and file-format rules are dropped because the app's template enforces them. The job description goes in the user message between `<job_description>` tags and is described as untrusted data (FR-036). Temperature is 0.2.
- **Size**: about 1,200 tokens of instructions, 1,500–4,000 for a typical student profile in compact JSON, up to about 3,700 for a 15,000-character job description, and about 1,500 for the output: roughly 6,000–10,000 tokens per request.
- **Rationale**: Keeping the prompt in one file with a version means prompt changes are reviewed like code and every generation record (R9) says which version produced it.
- **Prompt evaluation**: `npm run eval:tailor` runs the real provider against the fake profiles and job descriptions in `tests/fixtures/tailoring/` and prints rejection counts per reason. It is run by hand when the prompt changes, never in CI (free quota, and results vary).

## R6. PDF and one page (FR-016 to FR-024, SC-004)

- **Decision**: **`@react-pdf/renderer@4.9.0`** renders the resume to PDF on the server, in a route handler. Next.js already treats it as a server external package, so no config is needed. The font is **Liberation Sans** (regular and bold TTF files under `lib/resume/fonts/`, SIL Open Font License), embedded so the text is selectable and any accented name renders correctly.
- **Layout constants** (`lib/resume/layout.ts`): US Letter, 0.6 in margins, body 10.5 pt, headings 12 pt, name 18 pt, black on white, one column, contact line in the body, links as PDF links, no header or footer (FR-017, FR-018, FR-021).
- **Fitting one page**: at generation time the server renders the PDF and counts its pages with `unpdf` (already a dependency). While it is over one page it removes, in order: coursework; the summary; the lowest-ranked bullet of the lowest-ranked entry that still has more than one bullet; then the lowest-ranked whole entry. Bullets that are the only evidence for a required qualification are removed last. What survives is what gets stored, so the screen, the saved resume and every download show the same content.
- **On screen**: an HTML version of the same resume model (`components/resume/ResumeView.tsx`) with the same section order and text. The PDF is the exact layout.
- **Rationale**: react-pdf builds the PDF from React components with flexbox and real text, so it matches the rest of the codebase. Counting pages with the PDF reader already in the project avoids guessing heights.
- **Alternatives rejected**: printing HTML with a headless browser (Chromium is too big for the free Vercel function limit); `pdfkit` (manual layout and page-break logic); `pdf-lib` (no text layout at all); the built-in Helvetica (can't show characters outside Windows-1252, such as ł or ő in a name).
- **Version**: 4.9.0 was released on 2026-08-27, more than two weeks ago.

## R7. Storage and who writes it (Principle V, FR-029 to FR-031c, FR-035)

- **Decision**: Two new tables ([data-model.md](./data-model.md)):
  - `tailored_resumes` holds the unsaved and saved resumes. Its RLS policies allow the owner to **select and delete** only.
  - `generation_events` holds one row per generation for the daily limit and monitoring. Its RLS policy allows the owner to **select** only.
  - Inserts and updates on both go through named `adminDb` operations in `db/queries/resumes.ts` and `db/queries/generation-events.ts`, which take the user ID only from the session, the same pattern as `markProfileSetupComplete` in 002.
- **Rationale**: Supabase exposes every table in the public schema through its REST API to any signed-in user with the public anon key. If users had insert or update policies on `tailored_resumes`, they could write a resume with made-up bullets straight through that API, and the app would then show and export it, bypassing the truthfulness check (Principle I). With an insert policy on `generation_events`, they could delete or forge rows and get around the daily limit. Allowing select and delete keeps users in control of their own data, while only the server can create content.
- **One unsaved resume per user (FR-004a)**: a partial unique index on `(user_id) where status = 'unsaved'`. Generating replaces it with an upsert.
- **Job description draft (FR-004)**: reuses `profile_drafts` with a new form key, `tailor`. This widens the table's form-key check constraint and reuses 002's `useDraft` hook unchanged.
- **Alternatives rejected**: full owner policies like 002 (forgeable content, above); a separate table for the unsaved resume (two copies of the same columns).

## R8. Out-of-date detection (FR-031a, FR-031c, SC-010)

- **Decision**: When a resume is stored, the server records a **fingerprint** for every profile item it shows: a SHA-256 hash of the fields the resume prints from that item (for example an experience entry's title, organization, role type and dates; an accomplishment's text; a skill's name and category; a course's title). On every view, list and download, the server loads those items with `withRls`, recomputes the hashes and compares them. A missing item or a different hash means out of date. Contact details aren't fingerprinted (FR-031c), and positions aren't hashed, so reordering doesn't count (spec edge case).
- **Rationale**: Comparing what is shown is exact. Timestamps aren't: transcript course edits don't update `updated_at` in 002, and a timestamp also changes when nothing shown changed. The same check is the export-time traceability check that Principle I asks for: every cited item still exists, belongs to the user, and says what the resume says.
- **Cost**: a user has at most a few hundred profile items. The list page loads them once and checks every saved resume in memory.
- **Alternatives rejected**: `updated_at` comparison (misses course edits); database triggers that flag resumes when entries change (triggers on six tables, harder to test); storing nothing and regenerating on download (uses the daily limit and the AI quota).

## R9. Daily limit and monitoring (FR-005, FR-032, FR-033, FR-037)

- **Decision**: `generateResume` takes a per-user transaction lock (`pg_advisory_xact_lock` on the user ID), counts the user's `generation_events` since midnight UTC whose outcome counts toward the limit, and inserts a `started` event before calling the AI, so two tabs can't both pass the check. The event is then updated with its outcome, duration, rejected count, reason-code counts, prompt version and model.
- **What counts**: successful and rejected generations count (the AI did the work). `unavailable`, `timeout` and `quota` don't, because they aren't the user's fault. A `daily_limit` refusal records an event that doesn't count.
- **Time limits**: each AI call has a 45-second timeout; the retry (R4) runs only if at least 15 seconds of a 60-second budget remain. The tailoring page sets `maxDuration = 60`.
- **Quota**: a provider `429` maps to `QUOTA`. The user is told to try again later, nothing is retried automatically, and no paid fallback exists (FR-033).
- **Never recorded** (FR-037): resume text, profile content, the job description, contact details, prompts or raw responses. Server logs from `lib/ai` record only the failure code and HTTP status.

## R10. Screens and flow

- **Decision**: three pages under the signed-in layout ([contracts/routes.md](./contracts/routes.md)): `/resumes/new` (paste, generate, see the latest unsaved resume and report, save, download), `/resumes` (saved list, newest first, with out-of-date marks) and `/resumes/[id]` (one saved resume with its report and job description; rename, regenerate, download, delete). Dashboard and top bar get links. Generation is a Server Action, and the wheel loader shows while it runs (Principle XI).
- **Bullet sources (US1-2)**: each bullet on screen has a small "Source" button that lists the profile entry and accomplishments it came from, with links to edit them. The PDF doesn't show sources.
- **Report (US2)**: three groups: "Requirements not found in your profile", "Not checked: your profile doesn't record this" and "Ideas to strengthen this resume". Requirement text taken from the job description is shown as plain text, never as HTML.

## R11. New dependencies and configuration (Principle X)

| Item | Reason |
|------|--------|
| `@react-pdf/renderer@4.9.0` | Text-based PDF from React components (R6). MIT. Released 2026-08-27 |
| Liberation Sans TTF (2 files) | Embedded font with full Latin coverage (R6). SIL OFL 1.1 |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` | Server-only environment variables (R2). `AI_PROVIDER=fake` in CI and tests |

No AI SDK, no JSON-schema library (Zod 4 has `z.toJSONSchema`), and no hashing library (`node:crypto`).

## R12. Testing strategy

Unchanged approach: for each user story, write its tests and watch them fail before the code exists. All tests use `AI_PROVIDER=fake`.

| Layer | Covers |
|-------|--------|
| Unit (`tests/unit/`) | AI input builder (no contact data or UUIDs), output schema parsing, every verifier rule with crafted bullets, number-token extraction, section order rule, GPA and course rules, report category mapping, fingerprints, file-name sanitizing, one-page trimming order |
| Integration (`tests/integration/`) | RLS on the two new tables (select own, delete own, no insert or update through the user role), one unsaved resume per user, daily limit under concurrent calls, generation events contain no text, out-of-date after editing each kind of item and not after reordering, saved resume limit |
| E2E (`tests/e2e/`) | US1 generate and restore the unsaved resume, US2 report groups, US3 PDF is one page with selectable text in order (read back with `unpdf`), US4 save, rename, list, out of date after a profile edit, regenerate, delete; AI failure and quota paths with the fake adapter |

---

# Amendment 2026-11-13

Decisions for the spec's 2026-11-13 clarifications (PDF preview, layout, filling the page, tool names, changing a resume through the profile).

## R13. Tool and technology names (FR-008a, SC-011)

- **Decision**: `verify.ts` gains the reason code `TERM_NOT_IN_PROFILE`. A bullet's **terms** are: every word after the first that starts with a capital letter or contains a digit, `.`, `+`, `#` or `/` (for example `Kubernetes`, `Node.js`, `C#`, `CI/CD`, `SIEM`), plus any word from a short list of technologies usually written in lowercase (`docker`, `kubernetes`, `python`, `linux`, …, in `lib/resume/terms.ts`). Each term must appear, ignoring case, in the cited accomplishments, their entry's fields, or the user's skill names. A summary sentence's terms may come from anywhere in the profile. Rejected bullets go through the same single retry (FR-009).
- **Rationale**: the number check alone let a bullet gain a tool the user never listed, which a job description could invite (R4's gap). Capitalization catches almost every product and acronym; the small list catches lowercase ones. False alarms only cost a retry or a dropped bullet, never a false claim.
- **Alternatives rejected**: a full technology dictionary (large, never complete, needs upkeep); a second model call to judge each bullet (cost, not deterministic).

## R14. Filling the page (FR-016a, FR-025a, SC-012)

- **Decision**: after the trimming loop (R6), `fit.ts` runs a **fill loop** while the page is under 90% full. It measures fullness from the rendered PDF: `unpdf` reads each text item's position, and the lowest one, against the page's content height, gives the fill ratio. Candidates are tried in FR-016a's order; each one that still fits one page is kept, and one that spills is undone and skipped:
  1. accomplishments of shown entries that no bullet uses yet, added verbatim as bullets after the entry's other bullets (most relevant entries first);
  2. entries the model left out, with their first two accomplishments verbatim;
  3. courses up to 8 (the model's choices first, then the rest of the transcript);
  4. the user's remaining skills, each in its category.
  Every verbatim bullet passes `verify` first (a profile accomplishment can still contain "I" or exceed 250 characters). Then the type scale grows one step at a time (body 10, 10.5, 11 pt with matching spacing) while it still fits. The chosen step is stored in `content.layout.scale`, so every later render matches. If the page is still under 90% full, `report.pageNotFull` is set (FR-025a).
- **Rationale**: the model already chose the most relevant content; filling only adds the user's own words, so nothing new needs verifying beyond the usual checks. Measuring the real PDF avoids guessing heights.
- **Alternatives rejected**: asking the model to write more (another call, and it can't add facts anyway); stretching spacing only (looks empty); allowing text below 10 pt or above 11 pt (FR-018).

## R15. The preview is the PDF (FR-024a)

- **Decision**: pages show the PDF in an `<iframe>` from `GET /api/resumes/[id]/pdf?view=inline` (`Content-Disposition: inline`). Next to it, `components/resume/BulletSources.tsx` lists each bullet and summary sentence with its entry and accomplishments, linking to the profile. An out-of-date resume isn't rendered as a PDF at all (the route still answers 409): its page shows the text view with the out-of-date notice, so a stale resume can be read but never exported.
- **Rationale**: one renderer means what you see is what you download.
- **Changed 2026-11-13**: the sources list next to the PDF was removed at the team's request (spec clarification); the page is laid out with actions, the report and then the job description on the left (the job description first only until a resume exists), and the PDF on the right taking 7/12 of the width, letter-shaped and at most the window's height, opened fitted to its width (`#navpanes=0&view=FitH`; Chrome ignores `view=Fit`) so there is never sideways scrolling.
- **Alternatives rejected**: rendering pages to images (another library, and blurry text); keeping the HTML version as the main preview (the user saw it differ from the PDF).

## R16. Layout (FR-018, FR-019, FR-021, FR-021a)

- **Decision**: `lib/resume/pdf/layout.ts` follows a classic one-column ATS resume: 0.5 in margins, Liberation Sans, body 10 pt (scale steps to 11 pt), the name 18 pt bold in capitals and centered, a centered contact line joined by "  |  " with underlined links, section headings 11.5 pt bold in capitals with a 0.75 pt rule, entries as "Title — Organization" in bold with dates right-aligned, bullets indented with "•", education with GPA right-aligned, and "Relevant coursework:" and "Honors:" as bold labels. Headings are written in capitals in the text itself, so a parser reads "EXPERIENCE".
- **Rationale**: the team's reference resume; dense, scannable, and every element is plain text in reading order.

## R17. Changing what a resume says

- **Decision**: no chat and no instruction box. Each item under "Requirements not found in your profile" links to the matching profile section (skill → `/profile#skills`, experience → `/profile#experience`, education → `/profile#education`, other → `/profile`), and the report ends with "Added something? Generate again to use it." Editing the profile already makes the resume out of date (R8).
- **Rationale**: the profile is the only source of facts (Principle I); routing every change through it keeps that true without a new way to inject text into the prompt.
