# Quickstart: Validate Resume Tailoring

## 1. Prerequisites

The same as features 001 and 002 ([../002-user-profile/quickstart.md](../002-user-profile/quickstart.md) §1), plus:

- For tests and CI, nothing new: set `AI_PROVIDER=fake` (CI sets it in `.github/workflows/test.yml`).
- For trying the real thing locally: a free Groq account. In the Groq console, turn on **Zero Data Retention** (Data Controls), create an API key, and check the chosen model's limits (research §R1). Then in `.env.local`:

```bash
AI_PROVIDER=groq
AI_MODEL=openai/gpt-oss-120b
AI_API_KEY=replace-with-your-groq-key   # server only; never NEXT_PUBLIC_
```

Use only fake profiles when trying it (Principle V).

## 2. Run locally

```bash
npm install                 # adds @react-pdf/renderer
npx supabase start
npm run db:reset            # applies the new tables and the profile_drafts change
npm run dev                 # http://localhost:3000
```

In Supabase Studio (http://127.0.0.1:54323), `tailored_resumes` and `generation_events` should show **RLS enabled** with select and delete policies (resumes) or select only (events).

## 3. Manual walkthrough

1. Sign in with a fake account whose profile is set up and has at least two experience entries with accomplishments that include numbers, one project, one school with 5+ courses, and some skills.
2. Open **Tailor a resume** from the dashboard. Paste a fake job description from `tests/fixtures/tailoring/` and press **Generate**: the wheel spins, then a one-page resume and its report appear (US1-1, US2).
3. Click **Source** on a bullet: it names the entry and accomplishments it came from (US1-2). Check that every number on the resume appears in the profile (US1-3).
4. Close the tab, reopen `/resumes/new`: the same resume, report and job description are back (US1-8).
5. **Download PDF**: one page, named like `Jane_Doe_Resume_Acme.pdf`, text selectable in reading order, contact line at the top of the body (US3).
6. **Save**: company and title are pre-filled; save; it appears in **Resumes** (US4-1, US4-2). Rename it (US4-4).
7. Edit one accomplishment that the saved resume shows. Reopen it: "Out of date", download disabled (US4-6). **Regenerate**, then **Save**: same company and title, download works again (US4-7).
8. Reorder your projects: the resume does not go out of date (spec edge case).
9. In a second browser, as another fake user, open `/resumes/<first user's id>` and `/api/resumes/<id>/pdf`: "Not found" and `404` (FR-035).
10. Set `AI_API_KEY` to an invalid value and generate: "try again later", no resume, job description still there (FR-032).

## 4. Prompt evaluation (manual, real provider)

```bash
npm run eval:tailor
```

Runs every fake profile and job description in `tests/fixtures/tailoring/` through the real provider and prints, per case, bullets kept, bullets rejected by reason code, and whether the retry was needed. Run it when the prompt changes and paste the summary in the PR. Never run it with real personal data.

## 5. Automated tests

```bash
npm run test:unit           # verifier, numbers, ai-input privacy, assemble, report, fit, fingerprints
npm run test:int            # RLS, daily limit under concurrency, events hold no text, out-of-date
npm run test:e2e            # US1–US4 and failure paths, AI_PROVIDER=fake
```

Each acceptance scenario in the spec maps to at least one test, written before its code (Principle IX). The fake adapter has scripted answers for: a clean resume; a fabricated number; a bullet citing an unknown ref; a bullet mixing two entries; a pronoun; a fourth repeat of a verb; content too long for one page; a certification requirement; an instruction injected in the job description; and timeout, quota and invalid-JSON failures.
