# Contract: Routes

All pages are under the signed-in `(app)` layout. `proxy.ts` sends signed-out users to sign-in, and each page checks the session itself (001 §R4). A user whose profile setup isn't complete is sent to `/setup` (002).

## Pages

| Path | Shows | Notes |
|------|-------|-------|
| `/jobs` | "Matching jobs": preferences form; **Find jobs** with searches left today; last search time; failed-source notice; the job list (cards with title, company, posted, location, role kind, source, match meter and level in words, "Not reviewed by the AI" badge when applicable, **Read job description**, **Tailor resume**) | `export const maxDuration = 60`. Profile without skills, experience or projects: a message and links to `/profile` instead of the search (FR-002). A `running` search shows the wheel loader and refreshes until it finishes (FR-012). Each card has `id="job-<id>"`. |
| `/jobs/[id]` | One found job: title, company, location, role kind, posted date, source; "Why it fits" (profile items from `matches`); "Not found in your profile" (`gaps`); the AI's one-line reason; the full description as plain text; **View original posting**; **Tailor resume**; **Back to matching jobs** (`/jobs#job-<id>`) | Unknown id, another user's job, or a job from a replaced search: `notFound()` (FR-022). |
| `/jobs/discarded` *(added 2026-11-16)* | "Discarded jobs": each discarded job's title, company, place, posted date, **Put back in my searches**, **View original posting**; **Back to matching jobs** | Linked from `/jobs` as "Discarded jobs (n)" under the search panel (FR-030). |
| `/resumes/new` *(003)* | unchanged; a resume made from a found job also shows "Made for: <title> at <company> · View original posting" | |
| `/resumes/[id]` *(003)* | same addition | |

**View original posting**: `<a href={url} target="_blank" rel="noopener">`, with the source named next to it ("on Remote OK"). Not `noreferrer` and not `nofollow`, as Remote OK's terms ask (research §R1). The URL must be `https://`.

**Layout of `/jobs` (changed 2026-11-16 after user testing)**: on large screens the page uses the full window width and height (`ContentWidth` full width; `h-main-fill`) and never scrolls: the search panel is on the left, and the job list is a panel on the right with the last-search status on top and its own scrolling list. Each card has a trash button, **Discard <title>**. Smaller screens stack them and scroll the page.

Descriptions, gaps and reasons are rendered as React text, never as HTML (FR-007). Line breaks in descriptions are kept with `whitespace-pre-line`.

## Navigation

- Top bar: **Jobs** (`/jobs`), before **Resumes**.
- Dashboard: **Find matching jobs** (`/jobs`) next to **Tailor a resume**.

## No new route handlers

Searching and tailoring are Server Actions ([job-actions.md](./job-actions.md)). Job sources are only called from the server.
