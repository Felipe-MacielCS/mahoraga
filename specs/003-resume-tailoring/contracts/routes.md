# Contract: Routes

All pages are under the signed-in `(app)` layout. `proxy.ts` already sends signed-out users to sign-in; each page and the PDF route also check the session themselves (001 §R4). A user whose profile setup isn't complete is sent to `/setup` (002).

## Pages

| Path | Shows | Notes |
|------|-------|-------|
| `/resumes/new` | Job description form (auto-saved draft, form key `tailor`); after generating: the latest unsaved resume, its report, **Save**, **Download PDF**, **Generate again** | `export const maxDuration = 60`. If the profile has no experience or project accomplishments: a message and links to `/profile` sections instead of the form (FR-002). Shows remaining generations today. |
| `/resumes` | Saved resumes, newest first: company, job title, created date, "Out of date" badge | Empty state links to `/resumes/new`. |
| `/resumes/[id]` | One saved resume: resume, report, job description; **Rename**, **Download PDF** (disabled when out of date), **Regenerate**, **Delete** | Out-of-date notice explains why (FR-031a). Unknown or another user's id: `notFound()` (FR-035). Regenerating shows the new result on this page with **Save** (replaces) and **Discard**. |

Navigation: the top bar gets **Resumes** (`/resumes`); the dashboard gets **Tailor a resume** (`/resumes/new`) and **My resumes**.

## PDF route

`GET /api/resumes/[id]/pdf`

1. Checks the session (`getUser()` and `getSession()`), as the transcript route does; otherwise `401`.
2. Loads the resume with `withRls` (unsaved or saved); missing or another user's: `404`.
3. Runs the out-of-date check (research §R8); out of date: `409 { code: "OUT_OF_DATE" }`.
4. Loads the current contact details (FR-031c), renders `ResumeDocument` with `@react-pdf/renderer`, and returns it.

With `?view=inline` (the preview, research §R15) the disposition is `inline` instead of `attachment`; everything else is the same, including the 409 for an out-of-date resume.

Response headers: `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="<First>_<Last>_Resume_<Company>.pdf"` (FR-024; `lib/resume/file-name.ts` keeps letters, digits, `-` and `_`, maps accented letters to plain ones, and drops the company part when unknown), `Cache-Control: no-store`.

The route renders from stored `content`; it never calls the AI.
