import { readFileSync } from "node:fs";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { saveEducation } from "@/db/queries/entries";
import { addConfirmedCourses, saveCourse } from "@/db/queries/transcript";
import { transcriptCourses } from "@/db/schema";
import { confirmCoursesSchema, courseSchema, educationSchema } from "@/lib/profile/schemas";
import { importTranscript, MAX_TRANSCRIPT_BYTES } from "@/lib/profile/transcript-import.server";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// Transcript import (US7, contracts/transcript-import.md): a preview that
// stores nothing, every error code, confirming exactly the reviewed rows,
// duplicates, all-or-nothing batches, the 300 limit, and other users' schools.

const password = "transcript-password-1";
let userA: string;
let userB: string;
let tokenA: string;
let tokenB: string;
let schoolA: string;
let schoolB: string;

const fixture = (name: string, type = "application/pdf") =>
  new File([readFileSync(`tests/fixtures/transcripts/${name}`)], name, { type });

async function courseCount(educationId: string): Promise<number> {
  const [row] = await adminDb.select({ n: count() }).from(transcriptCourses).where(eq(transcriptCourses.educationId, educationId));
  return row.n;
}

beforeAll(async () => {
  const emailA = uniqueEmail("transcript-a");
  const emailB = uniqueEmail("transcript-b");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(emailB, password);
  tokenA = (await signedInClient(emailA, password)).session.access_token;
  tokenB = (await signedInClient(emailB, password)).session.access_token;
  const school = educationSchema.parse({ school: "Example University", credential: "B.S." });
  const a = await withRls(tokenA, (tx) => saveEducation(tx, school));
  const b = await withRls(tokenB, (tx) => saveEducation(tx, school));
  schoolA = a.ok ? a.data!.id : "";
  schoolB = b.ok ? b.data!.id : "";
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
});

describe("importTranscript", () => {
  it("returns a preview and writes nothing", async () => {
    const result = await importTranscript({ file: fixture("columns.pdf"), educationId: schoolA, accessToken: tokenA });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.educationId).toBe(schoolA);
    expect(result.preview.courses).toHaveLength(20);
    expect(await courseCount(schoolA)).toBe(0);
  });

  it("returns only the contract fields", async () => {
    const result = await importTranscript({ file: fixture("terms.pdf"), educationId: schoolA, accessToken: tokenA });
    if (!result.ok) throw new Error(result.code);
    expect(Object.keys(result.preview).sort()).toEqual(["courses", "educationId"]);
    expect(Object.keys(result.preview.courses[0]).sort()).toEqual(
      ["code", "credits", "duplicate", "grade", "gradeUnrecognized", "term", "title"].sort(),
    );
  });

  it("names each kind of failure", async () => {
    const cases: [File, string][] = [
      [fixture("not-a-pdf.txt", "text/plain"), "NOT_PDF"],
      [fixture("corrupt.pdf"), "UNREADABLE"],
      [fixture("image-only.pdf"), "NO_TEXT"],
      [new File([new Uint8Array(MAX_TRANSCRIPT_BYTES + 1)], "big.pdf"), "FILE_TOO_LARGE"],
    ];
    for (const [file, code] of cases) {
      expect(await importTranscript({ file, educationId: schoolA, accessToken: tokenA })).toEqual({ ok: false, code });
    }
    expect(await importTranscript({ file: fixture("columns.pdf"), educationId: schoolB, accessToken: tokenA })).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("confirming an import", () => {
  it("adds exactly the confirmed rows, then marks them as duplicates on a second import", async () => {
    const first = await importTranscript({ file: fixture("columns.pdf"), educationId: schoolA, accessToken: tokenA });
    if (!first.ok) throw new Error(first.code);
    const rows = first.preview.courses.slice(0, 5).map(({ code, title, term, grade, credits }) => ({ code, title, term, grade, credits }));
    rows[0].title = "Intro to Programming (edited)";
    const parsed = confirmCoursesSchema.parse({ educationId: schoolA, courses: rows });
    expect(await withRls(tokenA, (tx) => addConfirmedCourses(tx, schoolA, parsed.courses))).toEqual({ ok: true, data: { added: 5 } });
    expect(await courseCount(schoolA)).toBe(5);

    const second = await importTranscript({ file: fixture("columns.pdf"), educationId: schoolA, accessToken: tokenA });
    if (!second.ok) throw new Error(second.code);
    expect(second.preview.courses.slice(0, 5).map((c) => c.duplicate)).toEqual([true, true, true, true, true]);
    expect(second.preview.courses.slice(5).every((c) => !c.duplicate)).toBe(true);
  });

  it("rejects the whole batch when one row is invalid, naming it", () => {
    const result = confirmCoursesSchema.safeParse({
      educationId: schoolA,
      courses: [
        { title: "Fine", term: "Fall 2025", grade: "A" },
        { title: "Bad grade", term: "Fall 2025", grade: "92" },
      ],
    });
    expect(result.success ? null : { code: result.error.issues[0].message, path: result.error.issues[0].path.join(".") }).toEqual({
      code: "INVALID_GRADE",
      path: "courses.1.grade",
    });
  });

  it("refuses another user's school", async () => {
    const rows = confirmCoursesSchema.parse({ educationId: schoolB, courses: [{ title: "X", term: "Fall 2025" }] }).courses;
    expect(await withRls(tokenA, (tx) => addConfirmedCourses(tx, schoolB, rows))).toEqual({ ok: false, code: "NOT_FOUND" });
    const course = courseSchema.parse({ educationId: schoolB, title: "X", term: "Fall 2025" });
    expect(await withRls(tokenA, (tx) => saveCourse(tx, course))).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await courseCount(schoolB)).toBe(0);
  });

  it("refuses to go past 300 courses", async () => {
    const existing = await courseCount(schoolA);
    await adminDb.insert(transcriptCourses).values(
      Array.from({ length: 300 - existing }, (_, i) => ({ userId: userA, educationId: schoolA, title: `Filler ${i}`, term: "Fall 2020" })),
    );
    const rows = confirmCoursesSchema.parse({ educationId: schoolA, courses: [{ title: "One more", term: "Fall 2025" }] }).courses;
    expect(await withRls(tokenA, (tx) => addConfirmedCourses(tx, schoolA, rows))).toEqual({ ok: false, code: "LIMIT_REACHED" });
    const course = courseSchema.parse({ educationId: schoolA, title: "By hand", term: "Fall 2025" });
    expect(await withRls(tokenA, (tx) => saveCourse(tx, course))).toEqual({ ok: false, code: "LIMIT_REACHED" });
  });
});
