import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractLines, parseTranscript } from "@/lib/profile/transcript-parse";

// The transcript parser (FR-019c to FR-019f, SC-009), against the fake
// fixtures in tests/fixtures/transcripts (built by build.mts).

const fixture = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/transcripts/${name}`));
const expected = (name: string) => JSON.parse(readFileSync(`tests/fixtures/transcripts/${name}`, "utf8"));

const PERSONAL = ["Avery", "Example", "000000000", "Test Street", "01/01/2000"];

describe.each(["columns", "terms"])("%s.pdf", (name) => {
  it("reads at least 90% of the courses exactly (SC-009)", async () => {
    const parsed = parseTranscript(await extractLines(fixture(`${name}.pdf`)));
    const want: unknown[] = expected(`${name}.expected.json`);
    const matching = want.filter((row, index) => JSON.stringify(parsed[index]) === JSON.stringify(row));
    expect(parsed).toHaveLength(want.length);
    expect(matching.length / want.length).toBeGreaterThanOrEqual(0.9);
  });

  it("never returns personal details from the header (FR-019e)", async () => {
    const text = JSON.stringify(parseTranscript(await extractLines(fixture(`${name}.pdf`))));
    for (const value of PERSONAL) expect(text).not.toContain(value);
  });
});

describe("parseTranscript", () => {
  it("drops a grade it doesn't accept and flags the row", () => {
    const [row] = parseTranscript(["Fall 2025", "CS 3500 Software Practice 4.00 92"]);
    expect(row).toMatchObject({ grade: null, gradeUnrecognized: true, credits: 4 });
  });

  it("reads In Progress and IP as no grade, not flagged", () => {
    const rows = parseTranscript(["Fall 2025", "CS 3810 Computer Organization 4.00 In Progress", "CS 4150 Algorithms IP 3"]);
    expect(rows.map((r) => [r.grade, r.gradeUnrecognized])).toEqual([
      [null, false],
      [null, false],
    ]);
  });

  it("gives rows before any term heading no term", () => {
    const [row] = parseTranscript(["CS 1010 Intro to Programming 3.00 A"]);
    expect(row.term).toBeNull();
  });

  it("keeps a roman numeral at the end of a title", () => {
    const [row] = parseTranscript(["Fall 2025", "MATH 1210 Calculus I 4"]);
    expect(row).toMatchObject({ title: "Calculus I", credits: 4, grade: null, gradeUnrecognized: false });
  });

  it("drops lines that are not courses", () => {
    expect(parseTranscript(["Term GPA: 3.41 Term Credits: 29.00", "Page 1 of 2", "Total Credits Earned: 63"])).toEqual([]);
  });
});
