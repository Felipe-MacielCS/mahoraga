import "server-only";
import { withRls } from "@/db/client";
import { getEducation } from "@/db/queries/entries";
import { courseKey, existingCourseKeys } from "@/db/queries/transcript";
import { type ImportPreview, importPreviewSchema } from "./schemas";
import { extractLines, parseTranscript } from "./transcript-parse";

// Reads a transcript PDF into a preview for review (contracts/transcript-import.md
// steps 3 to 9). Stores nothing: the file and its text live only in memory for
// this call (FR-019d, FR-019e). Logs only the outcome code and the duration.

export const MAX_TRANSCRIPT_BYTES = 4 * 1024 * 1024;
const READ_TIMEOUT_MS = 10_000;

export type ImportErrorCode = "FILE_TOO_LARGE" | "NOT_PDF" | "UNREADABLE" | "NO_TEXT" | "NO_COURSES" | "NOT_FOUND" | "UNKNOWN";

export type ImportResult = { ok: true; preview: ImportPreview } | { ok: false; code: ImportErrorCode };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ReadTimeout extends Error {}

/** Resolves with the work, or rejects after `ms` (unpdf takes no abort signal). */
function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ReadTimeout()), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

function startsWithPdfMagic(bytes: Uint8Array): boolean {
  const magic = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
  return magic.every((byte, i) => bytes[i] === byte);
}

async function run(file: unknown, educationId: unknown, accessToken: string): Promise<ImportResult> {
  if (!(file instanceof Blob)) return { ok: false, code: "NOT_PDF" };
  if (file.size > MAX_TRANSCRIPT_BYTES) return { ok: false, code: "FILE_TOO_LARGE" };
  if (typeof educationId !== "string" || !UUID.test(educationId)) return { ok: false, code: "NOT_FOUND" };

  const school = await withRls(accessToken, (tx) => getEducation(tx, educationId));
  if (!school) return { ok: false, code: "NOT_FOUND" };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_TRANSCRIPT_BYTES) return { ok: false, code: "FILE_TOO_LARGE" };
  if (!startsWithPdfMagic(bytes)) return { ok: false, code: "NOT_PDF" };

  let lines: string[];
  try {
    lines = await withTimeout(extractLines(bytes), READ_TIMEOUT_MS);
  } catch {
    // Encrypted, corrupt, or too slow to read.
    return { ok: false, code: "UNREADABLE" };
  }
  if (lines.length === 0) return { ok: false, code: "NO_TEXT" };

  const parsed = parseTranscript(lines);
  if (parsed.length === 0) return { ok: false, code: "NO_COURSES" };

  const existing = await withRls(accessToken, (tx) => existingCourseKeys(tx, educationId));
  const preview = importPreviewSchema.parse({
    educationId,
    courses: parsed.map((course) => ({ ...course, duplicate: course.term !== null && existing.has(courseKey(course)) })),
  });
  return { ok: true, preview };
}

export async function importTranscript({
  file,
  educationId,
  accessToken,
}: {
  file: unknown;
  educationId: unknown;
  accessToken: string;
}): Promise<ImportResult> {
  const started = Date.now();
  let result: ImportResult;
  try {
    result = await run(file, educationId, accessToken);
  } catch {
    result = { ok: false, code: "UNKNOWN" };
  }
  console.info(`transcript import ${result.ok ? "OK" : result.code} in ${Date.now() - started} ms`);
  return result;
}
