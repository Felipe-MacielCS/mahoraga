# Contract: Job Source Adapters

Each source is one module in `lib/jobs/sources/`, exporting a `JobSource`:

```ts
type JobSource = {
  id: "greenhouse" | "lever" | "remoteok" | "arbeitnow";
  kind: "company_board" | "remote_board";
  /** One fetch unit: a company board, or the whole feed (Arbeitnow: one page). */
  boards(): string[];               // tokens from lib/jobs/companies.ts, or [""]
  fetchBoard(board: string, http: PoliteFetch): Promise<SourceResult>;
};

type SourceResult =
  | { ok: true; postings: NormalizedPosting[]; dropped: number }
  | { ok: false; code: "ROBOTS_DISALLOWED" | "UNREACHABLE" | "TIMEOUT" | "BAD_RESPONSE" | "TOO_LARGE" | "RATE_LIMITED" };

type NormalizedPosting = {
  source: JobSource["id"];
  board: string | null;
  externalId: string;
  title: string;          // 1–300
  company: string;        // 1–200
  location: string | null;
  remote: boolean;
  roleKind: "internship" | "part_time" | "full_time" | "contract" | null;
  postedAt: Date;         // within the last 30 days, not in the future (+1 day of slack)
  url: string;            // https only
  description: string;    // plain text, 1–20,000
};
```

*Changed in implementation:* `fetchBoard(board, http, now, page?)` takes a `Board = { token, company }` (the company name for Greenhouse and Lever comes with the board, from `companies.ts` or, in fake mode, `fake-sources.json`), a `now` for the 30-day rule, and Arbeitnow's page. `boardsFor(source, mode)` in `lib/jobs/sources/index.ts` replaces `boards()`. Arbeitnow's result adds `hasMore`. Greenhouse's `postedAt` is `first_published`, falling back to `updated_at` (the list now has a publish date, T000).

Adapters never call `fetch` directly; they receive `PoliteFetch` ([research §R2](../research.md)), which applies robots rules, the User-Agent, the per-host delay, timeouts and the size cap. A unit test fails if any file in `lib/jobs/sources/` contains `fetch(` other than through the helper.

## Mapping per source

| Field | Greenhouse | Lever | Remote OK | Arbeitnow |
|-------|-----------|-------|-----------|-----------|
| URL fetched | `boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` | `api.lever.co/v0/postings/{site}?mode=json` | `remoteok.com/api` | `www.arbeitnow.com/api/job-board-api?page={n}` |
| externalId | `id` | `id` | `id` | `slug` |
| title | `title` | `text` | `position` | `title` |
| company | company name from `companies.ts` | company name from `companies.ts` | `company` | `company_name` |
| location | `location.name` | `categories.location` | `location` | `location` |
| remote | location contains "remote" | `workplaceType === "remote"` | always true | `remote` |
| roleKind | from title | `categories.commitment`, else title | from title and `tags` | `job_types`, else title |
| postedAt | `first_published`, else `updated_at` | `createdAt` (ms) | `epoch` (s) | `created_at` (s) |
| url | `absolute_url` | `hostedUrl` | `url` | `url` |
| description | `content` (HTML-escaped HTML → text) | `descriptionPlain` + each `lists[].text` and its `content` as text + `additionalPlain` | `description` (HTML → text) | `description` (HTML → text) |
| skip | | | the first array element (legal notice) | |

Each response is parsed with a Zod schema that accepts unknown extra fields (`z.looseObject`) and requires only what the mapping uses. A posting that fails is dropped and counted in `dropped`; a response that isn't the expected shape at all is `BAD_RESPONSE`.

## Fixtures

`tests/fixtures/jobs/<source>/` holds saved responses with the real shape and fake content (Constitution V): fake companies ("Example Robotics"), fake URLs on the real hosts, and no real people's names or emails. Each source has:

- `ok.json`: several valid postings, including one internship, one remote job, one older than 30 days (dropped), and one with HTML that includes `<script>` and entities.
- `broken.json`: postings missing a title, a company or a URL, a bad date, and a non-`https` URL (all dropped).
- `not-json.txt`: for `BAD_RESPONSE`.
- `robots-allow.txt`, `robots-disallow.txt`.

With `JOB_SOURCES=fake`, `PoliteFetch` serves fixture files instead of the network, as named in `tests/fixtures/jobs/fake-sources.json`: the robots file per host, the fake company boards, and the feed per source (`e2e/<source>.json`; Arbeitnow's page n is `e2e/arbeitnow-n.json`, else empty). Dates in fixtures are tokens (`"{{iso:-3}}"`, `"{{ms:-3}}"`, `"{{s:-3}}"`, days from now) filled in when served, so the saved postings never age out. A test may write `fake-sources.local.json` (gitignored) to override hosts or feeds for one scenario (a disallowed source, `e2e/lever-quota.json` with the "Quota City" `FAKE_SCENARIO: quota` job, `e2e/remoteok-slow.json`). The e2e set has a city-only job, two `FAKE_REVIEW: reject` jobs, a duplicated posting, unrelated nursing and trucking jobs, and one description under 200 characters. The unit tests read `ok.json`, `broken.json` and `not-json.txt` directly.
