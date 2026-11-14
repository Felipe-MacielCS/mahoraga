# Contract: Transcript Import

## `POST /api/profile/transcript` (route handler, `app/api/profile/transcript/route.ts`)

Reads courses from an uploaded PDF and returns them for review. **It stores nothing**: the file and its text exist only in memory for the request (FR-019d, FR-019e). [research.md §R4–R5](../research.md) explains why this is a route handler and has no AI.

**Request**: `multipart/form-data` with `file` (the PDF) and `educationId` (uuid).

**Steps**:

1. Session: `getCurrentUser()`. Signed out → `401`.
2. `Content-Length` > 4 MB + 64 KB of multipart overhead → `413 FILE_TOO_LARGE` without reading the body.
3. Parse the form. Zod: `educationId` is a uuid, and `file` is a `File` of at most 4,194,304 bytes (`FILE_TOO_LARGE`).
4. Check that `educationId` is one of the user's education entries (through `withRls`). Otherwise → `404 NOT_FOUND`.
5. The first bytes must be `%PDF-`. Otherwise → `415 NOT_PDF`.
6. `extractText` with `unpdf`, with a 10-second timeout. Encrypted or corrupt → `422 UNREADABLE`. No text layer (image-only scan) → `422 NO_TEXT`.
7. `parseTranscript(lines)` (`lib/profile/transcript-parse.ts`, pure function). Zero rows → `422 NO_COURSES`.
8. Mark duplicates: a row whose `(code or title, term)` matches an existing course for that school (case-insensitive) gets `duplicate: true` (spec edge case).
9. Return `200` with the JSON body below, validated against its own Zod schema before sending.

**Response** (`200`):

```ts
type ImportPreview = {
  educationId: string;
  courses: {
    code: string | null;
    title: string;
    term: string | null;       // null → highlighted; user must fill it before confirming
    grade: Grade | null;       // only accepted grades; anything else → null
    gradeUnrecognized: boolean; // true when a grade-like value was dropped (row highlighted)
    credits: number | null;
    duplicate: boolean;        // review list unticks it by default
  }[];
};
```

Nothing else comes back: no raw text, no file name, no header lines.

**Errors**: `{ code: "FILE_TOO_LARGE" | "NOT_PDF" | "UNREADABLE" | "NO_TEXT" | "NO_COURSES" | "NOT_FOUND" | "UNKNOWN" }`. Each code has a fixed message that also says the courses can be added by hand (FR-019f, US7-6). Server logs record only the code and timings, never the file contents.

## Review and confirm (UI, `components/profile/TranscriptReview.tsx`)

- The preview shows as an editable table, one row per course, with columns: include checkbox, code, title, term, grade (select), credits.
- Duplicate rows start unticked. Rows with `term: null` or `gradeUnrecognized` are highlighted with a short note.
- The user can edit any cell, remove rows, add a blank row, or cancel. Cancel discards the preview, and nothing is saved.
- "Add N courses" calls `confirmImportedCourses` with exactly the ticked rows ([profile-actions.md](./profile-actions.md)).
- While the upload is being read, the wheel (`WheelLoader`) shows with the text "Reading your transcript…".

## Parser contract (`parseTranscript`)

```ts
function parseTranscript(lines: string[]): ParsedCourse[];
```

- Pure and deterministic, with no I/O. Unit-tested against `tests/fixtures/transcripts/*.pdf` (built by `tests/helpers/pdf.ts`, all fake) and the expected JSON next to each fixture.
- Keeps only course rows. Lines with no course pattern, such as student name, ID, address, date of birth, totals and page numbers, are dropped and never returned.
- Term: the latest heading matching a season and year (`Fall|Spring|Summer|Winter` with a 4-digit year, in either order). Rows before any heading get `term: null`.
- Accuracy target (SC-009): at least 90% of the fixture courses match their expected JSON exactly.
