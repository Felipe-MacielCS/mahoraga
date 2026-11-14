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
| postedAt | `updated_at` (list has no publish date) | `createdAt` (ms) | `epoch` (s) | `created_at` (s) |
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

With `JOB_SOURCES=fake`, `PoliteFetch` serves these files instead of the network: `ok.json` for every board, the robots file per host as named in `tests/fixtures/jobs/fake-sources.json`. The e2e fixtures add postings for each scenario (a city-only job, `FAKE_REVIEW: reject` jobs, a `FAKE_SCENARIO: quota` job in "Quota City").
