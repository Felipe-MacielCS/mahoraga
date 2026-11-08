import { extractTextItems } from "unpdf";
import { GRADES, type Grade } from "./constants";
import { normalizeTerm, TERM_PATTERN } from "./terms";

// Reads course rows from a transcript PDF (FR-019c to FR-019f, research.md §R5,
// contracts/transcript-import.md "Parser contract"). No AI and no I/O beyond
// reading the bytes it is given. Every line that is not a course row is
// dropped, so the student's name, ID, address and birth date never leave here.

export type ParsedCourse = {
  code: string | null;
  title: string;
  term: string | null;
  grade: Grade | null;
  /** A grade-like value was printed but isn't an accepted grade (row is highlighted). */
  gradeUnrecognized: boolean;
  credits: number | null;
};

/**
 * The PDF's text as lines, top to bottom, page by page: text items that share
 * a (rounded) baseline form one line, joined left to right.
 */
export async function extractLines(pdf: Uint8Array): Promise<string[]> {
  const { items } = await extractTextItems(pdf);
  const lines: string[] = [];
  for (const page of items) {
    const rows = new Map<number, { x: number; text: string }[]>();
    for (const item of page) {
      const text = item.str.trim();
      if (text === "") continue;
      const y = Math.round(item.y);
      const row = rows.get(y) ?? [];
      row.push({ x: item.x, text });
      rows.set(y, row);
    }
    // PDF y grows upward, so the top line has the largest y.
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      lines.push(
        rows
          .get(y)!
          .sort((a, b) => a.x - b.x)
          .map((cell) => cell.text)
          .join(" "),
      );
    }
  }
  return lines;
}

const CODE = /^([A-Z]{2,5}\s?\d{3,4}[A-Z]?)\s+(.+)$/;
const CREDITS = /^\d{1,2}(\.\d{1,2})?$/;
const TERM_HEADING = new RegExp(`^${TERM_PATTERN.source}$`, "i");

/** Accepted grades by lowercase spelling, plus the common abbreviations. */
const GRADE_WORDS = new Map<string, Grade>([
  ...GRADES.map((grade) => [grade.toLowerCase(), grade] as [string, Grade]),
  ["p", "Pass"],
  ["w", "Withdrawn"],
]);

/** Tokens meaning "no grade yet" (FR-019b): in progress. */
const IN_PROGRESS = new Set(["ip", "inprogress"]);

/** Grade-like tokens that aren't accepted: other letter scales, or a percentage. */
const OTHER_GRADE = /^(?:[A-F][+-]?|NC|NP|CR|AU|S|U|E)$/i;

function isCredits(token: string): boolean {
  return CREDITS.test(token) && Number(token) <= 30;
}

function isGradeLike(token: string): boolean {
  const lower = token.toLowerCase();
  return GRADE_WORDS.has(lower) || IN_PROGRESS.has(lower) || OTHER_GRADE.test(token) || (/^\d{2,3}$/.test(token) && Number(token) > 30);
}

function readGrade(token: string | null): { grade: Grade | null; gradeUnrecognized: boolean } {
  if (token === null) return { grade: null, gradeUnrecognized: false };
  const lower = token.toLowerCase();
  if (IN_PROGRESS.has(lower)) return { grade: null, gradeUnrecognized: false };
  const grade = GRADE_WORDS.get(lower);
  return grade ? { grade, gradeUnrecognized: false } : { grade: null, gradeUnrecognized: true };
}

/**
 * Splits "Title words 3.00 A" (credits then grade) or "Title words A 3"
 * (grade then credits) into the title and the trailing values.
 */
function splitTail(rest: string) {
  const tokens = rest.replace(/\bIn\s+Progress\b/gi, "InProgress").split(/\s+/);
  const last = tokens.at(-1) ?? "";
  const before = tokens.at(-2) ?? "";
  let credits: string | null = null;
  let grade: string | null = null;
  let end = tokens.length;
  if (tokens.length >= 3 && isCredits(before) && isGradeLike(last)) {
    [credits, grade, end] = [before, last, end - 2];
  } else if (tokens.length >= 3 && isGradeLike(before) && isCredits(last)) {
    [grade, credits, end] = [before, last, end - 2];
  } else if (tokens.length >= 2 && isCredits(last)) {
    [credits, end] = [last, end - 1];
  } else if (tokens.length >= 2 && isGradeLike(last) && !/^[A-F]$/i.test(last)) {
    // A lone single letter could be the end of a title, so it needs credits beside it.
    [grade, end] = [last, end - 1];
  }
  return { title: tokens.slice(0, end).join(" "), credits, grade };
}

/** Course rows from a transcript's lines (pure, deterministic). */
export function parseTranscript(lines: string[]): ParsedCourse[] {
  const courses: ParsedCourse[] = [];
  let term: string | null = null;

  for (const raw of lines) {
    const line = raw.trim().replace(/\s+/g, " ");
    if (line === "") continue;

    if (TERM_HEADING.test(line)) {
      term = normalizeTerm(line);
      continue;
    }

    const coded = CODE.exec(line);
    const code = coded ? coded[1].replace(/\s+/, " ") : null;
    const { title, credits, grade } = splitTail(coded ? coded[2] : line);
    if (!/[A-Za-z]/.test(title)) continue;
    // A row without a course code must look unmistakably like a course: a
    // grade and credits, and no "Label:" text (headers, totals).
    if (!code && (credits === null || grade === null || line.includes(":"))) continue;

    courses.push({
      code,
      title: title.slice(0, 200),
      term,
      ...readGrade(grade),
      credits: credits === null ? null : Number(credits),
    });
  }
  return courses;
}
