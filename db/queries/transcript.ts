import "server-only";
import { count, eq } from "drizzle-orm";
import { LIMITS } from "@/lib/profile/constants";
import { fail, ok, type ProfileResult } from "@/lib/profile/result";
import type { ConfirmedCourse, CourseInput } from "@/lib/profile/schemas";
import { compareTerms } from "@/lib/profile/terms";
import type { Tx } from "../client";
import { educationEntries, transcriptCourses } from "../schema";
import { discardDraft } from "./drafts";

// Transcript courses (US7). Every course belongs to one of the user's
// education entries; RLS and the composite foreign key keep it that way.
// Runs in the caller's withRls transaction.

export type Course = typeof transcriptCourses.$inferSelect;

/** Courses, optionally for one school, ordered by term (oldest first) then code. */
export async function listCourses(tx: Tx, educationId?: string): Promise<Course[]> {
  const query = tx.select().from(transcriptCourses);
  const rows = educationId ? await query.where(eq(transcriptCourses.educationId, educationId)) : await query;
  return rows.sort(
    (a, b) =>
      compareTerms(a.term, b.term) ||
      (a.code ?? "").localeCompare(b.code ?? "") ||
      a.title.localeCompare(b.title) ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );
}

/** How many courses each school has (for the delete warning, FR-015). */
export function countBySchool(courses: Course[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const course of courses) counts.set(course.educationId, (counts.get(course.educationId) ?? 0) + 1);
  return counts;
}

export async function getCourse(tx: Tx, id: string): Promise<Course | null> {
  const [row] = await tx.select().from(transcriptCourses).where(eq(transcriptCourses.id, id));
  return row ?? null;
}

async function ownsEducation(tx: Tx, educationId: string): Promise<boolean> {
  const rows = await tx.select({ id: educationEntries.id }).from(educationEntries).where(eq(educationEntries.id, educationId));
  return rows.length > 0;
}

async function courseCount(tx: Tx): Promise<number> {
  const [row] = await tx.select({ n: count() }).from(transcriptCourses);
  return row.n;
}

/** Adds or edits one course by hand (US7-1). No grade means in progress. */
export async function saveCourse(tx: Tx, input: CourseInput): Promise<ProfileResult<{ id: string }>> {
  const { id: givenId, ...fields } = input;
  if (!(await ownsEducation(tx, fields.educationId))) return fail("NOT_FOUND");
  let id = givenId;
  if (id) {
    const rows = await tx
      .update(transcriptCourses)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(transcriptCourses.id, id))
      .returning({ id: transcriptCourses.id });
    if (rows.length === 0) return fail("NOT_FOUND");
  } else {
    if ((await courseCount(tx)) >= LIMITS.courses) return fail("LIMIT_REACHED");
    [{ id }] = await tx.insert(transcriptCourses).values(fields).returning({ id: transcriptCourses.id });
  }
  await discardDraft(tx, givenId ? `course:${givenId}` : "course:new");
  return ok({ id });
}

/** Inserts exactly the reviewed rows of an import, in one statement (FR-019d). */
export async function addConfirmedCourses(
  tx: Tx,
  educationId: string,
  rows: ConfirmedCourse[],
): Promise<ProfileResult<{ added: number }>> {
  if (!(await ownsEducation(tx, educationId))) return fail("NOT_FOUND");
  if ((await courseCount(tx)) + rows.length > LIMITS.courses) return fail("LIMIT_REACHED");
  await tx.insert(transcriptCourses).values(rows.map((row) => ({ ...row, educationId })));
  return ok({ added: rows.length });
}

/** "code-or-title|term", lowercased: how an imported row is matched to an existing course. */
export function courseKey(course: { code: string | null; title: string; term: string | null }): string {
  return `${(course.code ?? course.title).trim().toLowerCase()}|${(course.term ?? "").trim().toLowerCase()}`;
}

/** Keys of the school's existing courses, for marking duplicates in a preview. */
export async function existingCourseKeys(tx: Tx, educationId: string): Promise<Set<string>> {
  const rows = await tx
    .select({ code: transcriptCourses.code, title: transcriptCourses.title, term: transcriptCourses.term })
    .from(transcriptCourses)
    .where(eq(transcriptCourses.educationId, educationId));
  return new Set(rows.map(courseKey));
}

/** Whether the user has any education entry (a course needs one, US7-2). */
export async function hasEducation(tx: Tx): Promise<boolean> {
  const rows = await tx.select({ id: educationEntries.id }).from(educationEntries).limit(1);
  return rows.length > 0;
}
