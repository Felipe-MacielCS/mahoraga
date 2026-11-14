import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { getLatestUnsaved, getResume, saveUnsaved } from "@/db/queries/resumes";
import {
  accomplishments,
  educationEntries,
  experienceEntries,
  profiles,
  projectEntries,
  skills,
  transcriptCourses,
} from "@/db/schema";
import { isOutOfDate } from "@/lib/resume/fingerprint";
import { generateResumeFor } from "@/lib/resume/generate.server";
import { jobText, seedProfile } from "../helpers/seed-profile";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-031a, FR-031c, SC-010, research.md §R8: a resume goes out of date when
// an item it shows is edited or deleted, and not for anything else.

const password = "out-of-date-password-1";

let userId: string;
let token: string;
let savedId: string;
let unsavedId: string;

beforeAll(async () => {
  const email = uniqueEmail("ood");
  userId = await createPasswordUser(email, password);
  await seedProfile(userId, "student");
  token = (await signedInClient(email, password)).session.access_token;
  const first = await generateResumeFor({ id: userId }, token, jobText("software-intern", "clean"));
  if (!first.ok || !first.data) throw new Error("generation failed");
  const saved = await saveUnsaved(userId, first.data.id, { company: "Acme Robotics", jobTitle: "Intern" });
  if (!saved.ok) throw new Error("save failed");
  savedId = saved.id;
  const second = await generateResumeFor({ id: userId }, token, jobText("software-intern", "clean"));
  if (!second.ok || !second.data) throw new Error("generation failed");
  unsavedId = second.data.id;
});

afterAll(async () => {
  await deleteUser(userId);
});

async function outOfDate(id: string): Promise<boolean> {
  return withRls(token, async (tx) => {
    const resume = await getResume(tx, id);
    if (!resume) throw new Error("resume missing");
    return isOutOfDate(resume.fingerprints, await loadProfileForResume(tx));
  });
}

/** Applies a change, checks both resumes, then undoes the change. */
async function check(change: () => Promise<unknown>, undo: () => Promise<unknown>) {
  await change();
  try {
    return { saved: await outOfDate(savedId), unsaved: await outOfDate(unsavedId) };
  } finally {
    await undo();
  }
}

const mine = <T extends { userId: unknown }>(table: T) => eq((table as unknown as typeof experienceEntries).userId, userId);

/** Changes one column of the rows matching `where`, checks, and puts the original value back by id. */
async function setText<T>(table: T, column: string, where: ReturnType<typeof sql>, value: unknown, original: unknown) {
  const rows = await adminDb.execute<{ id: string }>(sql`select id from ${table} where ${where}`);
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) throw new Error(`no rows to change for ${column}`);
  const set = (v: unknown) =>
    adminDb.execute(sql`update ${table} set ${sql.identifier(column)} = ${v} where id in ${sql.raw(`(${ids.map((id) => `'${id}'`).join(",")})`)}`);
  return check(() => set(value), () => set(original));
}

describe("out-of-date detection", () => {
  beforeEach(async () => {
    expect(await outOfDate(savedId)).toBe(false);
    expect(await outOfDate(unsavedId)).toBe(false);
  });

  it("starts up to date and both resumes are stored", async () => {
    const latest = await withRls(token, getLatestUnsaved);
    expect(latest?.id).toBe(unsavedId);
  });

  const edits: Array<[string, () => Promise<{ saved: boolean; unsaved: boolean }>]> = [
    ["an experience title", () => setText(experienceEntries, "title", sql`user_id = ${userId} and title = 'Software Engineering Intern'`, "Changed", "Software Engineering Intern")],
    ["a project name", () => setText(projectEntries, "name", sql`user_id = ${userId} and name = 'Campus Events Finder'`, "Changed", "Campus Events Finder")],
    ["an accomplishment's text", () => setText(accomplishments, "text", sql`user_id = ${userId} and text like 'Fixed 15 bugs%'`, "Fixed bugs", "Fixed 15 bugs reported by the operations team")],
    ["the education GPA", () => setText(educationEntries, "gpa", sql`user_id = ${userId}`, 3.9, 3.6)],
    ["a shown course title", () => setText(transcriptCourses, "title", sql`user_id = ${userId} and title = 'Data Structures'`, "Changed", "Data Structures")],
    ["a shown skill name", () => setText(skills, "name", sql`user_id = ${userId} and name = 'TypeScript'`, "TS", "TypeScript")],
  ];

  it.each(edits)("marks both resumes out of date after editing %s", async (_name, run) => {
    expect(await run()).toEqual({ saved: true, unsaved: true });
  });

  it("does not mark them after adding something the resume doesn't show", async () => {
    // The fill pass (FR-016a) can show every existing course, so this adds a new one.
    const [education] = await adminDb.select({ id: educationEntries.id }).from(educationEntries).where(mine(educationEntries));
    let courseId = "";
    const result = await check(
      async () => {
        const [row] = await adminDb
          .insert(transcriptCourses)
          .values({ userId, educationId: education.id, title: "Compilers", term: "Spring 2026" })
          .returning({ id: transcriptCourses.id });
        courseId = row.id;
      },
      () => adminDb.delete(transcriptCourses).where(eq(transcriptCourses.id, courseId)),
    );
    expect(result).toEqual({ saved: false, unsaved: false });
  });

  it("does not mark them after reordering projects or skills", async () => {
    const swap = (table: typeof projectEntries | typeof skills) =>
      adminDb.transaction(async (tx) => {
        await tx.execute(sql`set constraints all deferred`);
        await tx.execute(sql`update ${table} set position = case position when 0 then 1 when 1 then 0 else position end where user_id = ${userId}`);
      });
    expect(await check(() => swap(projectEntries), () => swap(projectEntries))).toEqual({ saved: false, unsaved: false });
    expect(await check(() => swap(skills), () => swap(skills))).toEqual({ saved: false, unsaved: false });
  });

  it("does not mark them after changing contact details (FR-031c)", async () => {
    const result = await check(
      () => adminDb.update(profiles).set({ phone: "+15550100100" }).where(eq(profiles.userId, userId)),
      () => adminDb.update(profiles).set({ phone: "+15550100199" }).where(eq(profiles.userId, userId)),
    );
    expect(result).toEqual({ saved: false, unsaved: false });
  });

  it("marks both resumes out of date after deleting a shown accomplishment", async () => {
    const [row] = await adminDb
      .select()
      .from(accomplishments)
      .where(and(mine(accomplishments), sql`text like 'Fixed 15 bugs%'`));
    await adminDb.delete(accomplishments).where(eq(accomplishments.id, row.id));
    try {
      expect(await outOfDate(savedId)).toBe(true);
      expect(await outOfDate(unsavedId)).toBe(true);
    } finally {
      await adminDb.insert(accomplishments).values(row);
    }
  });
});
