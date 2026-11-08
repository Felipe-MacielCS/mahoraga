// Builds the fake transcript fixtures used by the parser, import and e2e tests
// (specs/002-user-profile/tasks.md T003). Run from the repo root:
//
//   node tests/fixtures/transcripts/build.mts
//
// Each PDF and its *.expected.json come from the same data below, so the
// expected rows are exactly what is printed. Everything here is invented:
// no real student, school, ID or address (Constitution V).

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorruptPdf, buildImageOnlyPdf, buildTextPdf, type PdfLine } from "../../helpers/pdf.ts";

type Grade =
  | "A+" | "A" | "A-" | "B+" | "B" | "B-" | "C+" | "C" | "C-"
  | "D+" | "D" | "D-" | "F" | "Pass" | "Fail" | "Withdrawn";

type ExpectedCourse = {
  code: string;
  title: string;
  term: string;
  grade: Grade | null;
  gradeUnrecognized: boolean;
  credits: number | null;
};

/** One printed course: what the PDF shows, and what the parser must return. */
type Row = { code: string; title: string; credits: string; gradeText: string; grade: Grade | null; unrecognized?: boolean };

const here = dirname(fileURLToPath(import.meta.url));

// The personal details a parser must never return (FR-019e). Tests assert
// that none of these strings appear in any parsed field.
const header: PdfLine[] = [
  "Example University - Office of the Registrar",
  "Official Academic Transcript",
  "Student: Avery Example",
  "Student ID: 000000000",
  "Address: 1 Test Street, Example City",
  "Date of Birth: 01/01/2000",
  "",
];

function expected(term: string, rows: Row[]): ExpectedCourse[] {
  return rows.map((r) => ({
    code: r.code,
    title: r.title,
    term,
    grade: r.grade,
    gradeUnrecognized: r.unrecognized ?? false,
    credits: r.credits === "" ? null : Number(r.credits),
  }));
}

// ---------- columns.pdf: code | title | credits | grade, as separate columns ----------

const fall2025: Row[] = [
  { code: "CS 1010", title: "Intro to Programming", credits: "3.00", gradeText: "A", grade: "A" },
  { code: "CS 1020", title: "Programming Lab", credits: "1.00", gradeText: "A-", grade: "A-" },
  { code: "MATH 1210", title: "Calculus I", credits: "4.00", gradeText: "B+", grade: "B+" },
  { code: "ENGL 1010", title: "Academic Writing", credits: "3.00", gradeText: "B", grade: "B" },
  { code: "HIST 1700", title: "American Civilization", credits: "3.00", gradeText: "A", grade: "A" },
  { code: "PHYS 2210", title: "Physics for Scientists", credits: "4.00", gradeText: "C+", grade: "C+" },
  { code: "CS 1030", title: "Foundations of Computing", credits: "3.00", gradeText: "B-", grade: "B-" },
  { code: "COMM 1020", title: "Public Speaking", credits: "2.00", gradeText: "P", grade: "Pass" },
  { code: "ART 1010", title: "Drawing Basics", credits: "3.00", gradeText: "W", grade: "Withdrawn" },
  { code: "MATH 1220", title: "Discrete Structures", credits: "3.00", gradeText: "A+", grade: "A+" },
];

const spring2026: Row[] = [
  { code: "CS 2420", title: "Data Structures", credits: "4.00", gradeText: "A", grade: "A" },
  { code: "CS 2100", title: "Discrete Mathematics", credits: "3.00", gradeText: "B+", grade: "B+" },
  { code: "MATH 2210", title: "Calculus III", credits: "4.00", gradeText: "C", grade: "C" },
  { code: "CS 3500", title: "Software Practice", credits: "4.00", gradeText: "92", grade: null, unrecognized: true },
  { code: "WRTG 2010", title: "Intermediate Writing", credits: "3.00", gradeText: "A-", grade: "A-" },
  { code: "BIOL 1010", title: "General Biology", credits: "3.00", gradeText: "D+", grade: "D+" },
  { code: "ECON 2010", title: "Principles of Microeconomics", credits: "3.00", gradeText: "C-", grade: "C-" },
  { code: "CS 3810", title: "Computer Organization", credits: "4.00", gradeText: "In Progress", grade: null },
  { code: "PHIL 1000", title: "Introduction to Philosophy", credits: "3.00", gradeText: "F", grade: "F" },
  { code: "MUSC 1010", title: "Music Appreciation", credits: "1.50", gradeText: "Fail", grade: "Fail" },
];

const columnX = { code: 50, title: 130, credits: 400, grade: 470 };

function columnRows(rows: Row[]): PdfLine[] {
  return rows.map((r) => [
    { x: columnX.code, text: r.code },
    { x: columnX.title, text: r.title },
    { x: columnX.credits, text: r.credits },
    { x: columnX.grade, text: r.gradeText },
  ]);
}

const columnHeading: PdfLine = [
  { x: columnX.code, text: "Course" },
  { x: columnX.title, text: "Title" },
  { x: columnX.credits, text: "Credits" },
  { x: columnX.grade, text: "Grade" },
];

const columnsPdf = buildTextPdf([
  [
    ...header,
    "Fall 2025",
    columnHeading,
    ...columnRows(fall2025),
    "Term GPA: 3.41    Term Credits: 29.00",
    "Page 1 of 2",
  ],
  [
    "Spring 2026",
    columnHeading,
    ...columnRows(spring2026),
    "Term GPA: 2.88    Term Credits: 32.50",
    "Cumulative GPA: 3.15",
    "Page 2 of 2",
  ],
]);

const columnsExpected = [...expected("Fall 2025", fall2025), ...expected("Spring 2026", spring2026)];

// ---------- terms.pdf: "2025 Fall" headings, one text run per course, grade before credits ----------

const terms: Array<{ heading: string; term: string; rows: Row[] }> = [
  {
    heading: "2025 Fall",
    term: "Fall 2025",
    rows: [
      { code: "MATH 2270", title: "Linear Algebra", credits: "4", gradeText: "A-", grade: "A-" },
      { code: "CHEM 1210", title: "General Chemistry", credits: "4", gradeText: "B", grade: "B" },
      { code: "CS 2810", title: "Computer Systems", credits: "3", gradeText: "A", grade: "A" },
      { code: "STAT 2050", title: "Probability", credits: "3", gradeText: "B+", grade: "B+" },
      { code: "SPAN 1010", title: "Beginning Spanish", credits: "4", gradeText: "A", grade: "A" },
      { code: "KINES 1100", title: "Fitness for Life", credits: "1", gradeText: "P", grade: "Pass" },
      { code: "GEOG 1000", title: "Physical Geography", credits: "3", gradeText: "W", grade: "Withdrawn" },
    ],
  },
  {
    heading: "2026 Spring",
    term: "Spring 2026",
    rows: [
      { code: "CS 3100", title: "Models of Computation", credits: "3", gradeText: "B-", grade: "B-" },
      { code: "CS 3200", title: "Scientific Computing", credits: "3", gradeText: "A", grade: "A" },
      { code: "CS 3505", title: "Software Practice II", credits: "3", gradeText: "B+", grade: "B+" },
      { code: "MATH 3220", title: "Analysis", credits: "3", gradeText: "C+", grade: "C+" },
      { code: "ENGL 2600", title: "Critical Reading", credits: "3", gradeText: "A-", grade: "A-" },
      { code: "PSY 1010", title: "General Psychology", credits: "3", gradeText: "D", grade: "D" },
      { code: "CS 3020", title: "Ethics in Computing", credits: "2", gradeText: "A+", grade: "A+" },
    ],
  },
  {
    heading: "2026 Summer",
    term: "Summer 2026",
    rows: [
      { code: "CS 4150", title: "Algorithms", credits: "3", gradeText: "IP", grade: null },
      { code: "CS 4400", title: "Computer Systems II", credits: "4", gradeText: "B", grade: "B" },
      { code: "MATH 4800", title: "Undergraduate Research", credits: "2", gradeText: "Pass", grade: "Pass" },
      { code: "CS 4540", title: "Web Software Architecture", credits: "3", gradeText: "D-", grade: "D-" },
      { code: "CS 4960", title: "Special Topics", credits: "3", gradeText: "85", grade: null, unrecognized: true },
      { code: "CS 4000", title: "Senior Capstone Design", credits: "3", gradeText: "C", grade: "C" },
      { code: "COMM 3050", title: "Technical Communication", credits: "3", gradeText: "A", grade: "A" },
    ],
  },
];

const termsLines: PdfLine[] = [...header];
for (const t of terms) {
  termsLines.push(t.heading);
  for (const r of t.rows) termsLines.push(`${r.code} ${r.title} ${r.gradeText} ${r.credits}`);
  termsLines.push("");
}
termsLines.push("Total Credits Earned: 63");

const termsPdf = buildTextPdf([termsLines]);
const termsExpected = terms.flatMap((t) => expected(t.term, t.rows));

// ---------- write ----------

function write(name: string, data: Uint8Array | string) {
  writeFileSync(join(here, name), data);
}

write("columns.pdf", columnsPdf);
write("columns.expected.json", `${JSON.stringify(columnsExpected, null, 2)}\n`);
write("terms.pdf", termsPdf);
write("terms.expected.json", `${JSON.stringify(termsExpected, null, 2)}\n`);
write("image-only.pdf", buildImageOnlyPdf());
write("corrupt.pdf", buildCorruptPdf());
write("not-a-pdf.txt", "This is a plain text file pretending to be a transcript.\n");

console.log(`columns.pdf: ${columnsExpected.length} courses; terms.pdf: ${termsExpected.length} courses`);
