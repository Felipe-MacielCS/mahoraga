import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { getDraft, saveDraft } from "@/db/queries/drafts";
import {
  deleteEntry,
  entryDeletionImpact,
  getExperience,
  listEducation,
  listExperience,
  saveEducation,
  saveExperience,
} from "@/db/queries/entries";
import { accomplishments, educationEntries, experienceEntries, transcriptCourses } from "@/db/schema";
import { educationSchema, experienceSchema } from "@/lib/profile/schemas";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// Entries (US3, US4): permanent IDs (FR-020 to FR-022, SC-003), ordering
// (FR-019g), cascades, limits, and other users' IDs (FR-025).

const password = "entries-password-1";
let userA: string;
let userB: string;
let tokenA: string;
let tokenB: string;

const asA = <T>(fn: Parameters<typeof withRls<T>>[1]) => withRls(tokenA, fn);

beforeAll(async () => {
  const emailA = uniqueEmail("entries-a");
  const emailB = uniqueEmail("entries-b");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(emailB, password);
  tokenA = (await signedInClient(emailA, password)).session.access_token;
  tokenB = (await signedInClient(emailB, password)).session.access_token;
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
});

const experience = (overrides: Record<string, unknown> = {}) =>
  experienceSchema.parse({
    title: "Software Intern",
    organization: "Example Org",
    startMonth: "2024-01",
    endMonth: "",
    isCurrent: true,
    accomplishments: [{ text: "First" }],
    ...overrides,
  });

async function savedId(result: { ok: boolean; data?: { id: string } }): Promise<string> {
  expect(result.ok).toBe(true);
  return result.data!.id;
}

describe("experience", () => {
  it("keeps the entry and unchanged accomplishment IDs across an edit (SC-003)", async () => {
    const id = await savedId(
      await asA((tx) =>
        saveExperience(tx, experience({ accomplishments: [{ text: "One" }, { text: "Two" }, { text: "Three" }] })),
      ),
    );
    const before = await asA((tx) => getExperience(tx, id));
    const [one, two, three] = before!.accomplishments;

    const edited = await asA((tx) =>
      saveExperience(
        tx,
        experience({
          id,
          title: "Software Engineer Intern",
          accomplishments: [
            { id: one.id, text: "One" },
            { id: two.id, text: "Two, improved" },
            { text: "Four" },
          ],
        }),
      ),
    );
    expect(edited).toEqual({ ok: true, data: { id } });

    const after = await asA((tx) => getExperience(tx, id));
    expect(after!.title).toBe("Software Engineer Intern");
    expect(after!.accomplishments.map((a) => a.text)).toEqual(["One", "Two, improved", "Four"]);
    expect(after!.accomplishments[0].id).toBe(one.id);
    expect(after!.accomplishments[1].id).toBe(two.id);
    expect([one.id, two.id, three.id]).not.toContain(after!.accomplishments[2].id);
    expect(await adminDb.select().from(accomplishments).where(eq(accomplishments.id, three.id))).toHaveLength(0);
  });

  it("lists current roles first, then the most recent end month", async () => {
    await asA((tx) => saveExperience(tx, experience({ title: "Old", isCurrent: false, startMonth: "2020-01", endMonth: "2020-06" })));
    await asA((tx) => saveExperience(tx, experience({ title: "Recent", isCurrent: false, startMonth: "2022-01", endMonth: "2023-06" })));
    const titles = (await asA(listExperience)).map((entry) => entry.title);
    expect(titles.slice(-2)).toEqual(["Recent", "Old"]);
    expect(titles[0]).not.toBe("Recent");
  });

  it("refuses an accomplishment ID from another entry", async () => {
    const first = await savedId(await asA((tx) => saveExperience(tx, experience({ title: "First entry" }))));
    const second = await savedId(await asA((tx) => saveExperience(tx, experience({ title: "Second entry" }))));
    const foreign = (await asA((tx) => getExperience(tx, first)))!.accomplishments[0].id;
    const result = await asA((tx) => saveExperience(tx, experience({ id: second, accomplishments: [{ id: foreign, text: "Moved" }] })));
    expect(result).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("deletes the entry with its accomplishments and its draft", async () => {
    const id = await savedId(await asA((tx) => saveExperience(tx, experience({ title: "To delete" }))));
    await asA((tx) => saveDraft(tx, `experience:${id}`, { title: "Half edited" }));
    expect(await asA((tx) => deleteEntry(tx, "experience", id))).toEqual({ ok: true });
    expect(await asA((tx) => getExperience(tx, id))).toBeNull();
    expect(await adminDb.select().from(accomplishments).where(eq(accomplishments.experienceId, id))).toHaveLength(0);
    expect(await asA((tx) => getDraft(tx, `experience:${id}`))).toBeNull();
  });

  it("deletes the new-entry draft when a new entry is saved", async () => {
    await asA((tx) => saveDraft(tx, "experience:new", { title: "Typing" }));
    await asA((tx) => saveExperience(tx, experience({ title: "Saved from draft" })));
    expect(await asA((tx) => getDraft(tx, "experience:new"))).toBeNull();
  });

  it("treats another user's entry as missing (FR-025)", async () => {
    const own = await savedId(await asA((tx) => saveExperience(tx, experience({ title: "Mine" }))));
    expect(await withRls(tokenB, (tx) => saveExperience(tx, experience({ id: own, title: "Taken" })))).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(await withRls(tokenB, (tx) => deleteEntry(tx, "experience", own))).toEqual({ ok: false, code: "NOT_FOUND" });
    expect((await asA((tx) => getExperience(tx, own)))!.title).toBe("Mine");
  });

  it("two tabs saving the same entry: the last save wins, same ID", async () => {
    const id = await savedId(await asA((tx) => saveExperience(tx, experience({ title: "Tab" }))));
    await asA((tx) => saveExperience(tx, experience({ id, title: "Tab one" })));
    await asA((tx) => saveExperience(tx, experience({ id, title: "Tab two" })));
    const rows = await adminDb.select().from(experienceEntries).where(eq(experienceEntries.id, id));
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Tab two");
  });

  it("refuses the 51st entry", async () => {
    const existing = (await asA(listExperience)).length;
    await adminDb.insert(experienceEntries).values(
      Array.from({ length: 50 - existing }, (_, i) => ({
        userId: userA,
        title: `Filler ${i}`,
        organization: "Example Org",
        startMonth: "2019-01-01",
        isCurrent: true,
      })),
    );
    expect(await asA((tx) => saveExperience(tx, experience({ title: "One too many" })))).toEqual({
      ok: false,
      code: "LIMIT_REACHED",
    });
  });
});

const education = (overrides: Record<string, unknown> = {}) =>
  educationSchema.parse({ school: "Example University", credential: "B.S.", ...overrides });

describe("education", () => {
  it("lists in-progress schools first, then the most recent graduation", async () => {
    const future = `${new Date().getFullYear() + 2}-05`;
    await withRls(tokenB, (tx) => saveEducation(tx, education({ school: "Old College", startMonth: "2010-09", endMonth: "2014-05" })));
    await withRls(tokenB, (tx) => saveEducation(tx, education({ school: "Recent College", startMonth: "2015-09", endMonth: "2019-05" })));
    await withRls(tokenB, (tx) => saveEducation(tx, education({ school: "Future University", startMonth: "2023-09", endMonth: future })));
    const schools = (await withRls(tokenB, listEducation)).map((entry) => entry.school);
    expect(schools).toEqual(["Future University", "Recent College", "Old College"]);
  });

  it("stores the GPA exactly as entered", async () => {
    const result = await withRls(tokenB, (tx) => saveEducation(tx, education({ school: "GPA School", gpa: "3.85", gpaScale: "4.0" })));
    const id = await savedId(result);
    const [row] = await adminDb.select().from(educationEntries).where(eq(educationEntries.id, id));
    expect(row.gpa).toBe(3.85);
    expect(row.gpaScale).toBe(4);
  });

  it("reports how many courses a deletion removes, and cascades to them", async () => {
    const id = await savedId(await withRls(tokenB, (tx) => saveEducation(tx, education({ school: "Courses School" }))));
    await adminDb.insert(transcriptCourses).values([
      { userId: userB, educationId: id, title: "Intro", term: "Fall 2025" },
      { userId: userB, educationId: id, title: "Calculus", term: "Fall 2025" },
    ]);
    expect(await withRls(tokenB, (tx) => entryDeletionImpact(tx, "education", id))).toEqual({ ok: true, data: { courses: 2 } });
    expect(await asA((tx) => entryDeletionImpact(tx, "education", id))).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await withRls(tokenB, (tx) => deleteEntry(tx, "education", id))).toEqual({ ok: true });
    expect(await adminDb.select().from(transcriptCourses).where(eq(transcriptCourses.educationId, id))).toHaveLength(0);
  });
});
