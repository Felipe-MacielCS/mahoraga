import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { deleteEntry, getProject, listProjects, moveEntry, reorder, saveProject } from "@/db/queries/entries";
import { addSkill, deleteSkill, listSkills, skillDeletionImpact, updateSkill } from "@/db/queries/skills";
import { projectSkills, skills } from "@/db/schema";
import { projectSchema, skillSchema } from "@/lib/profile/schemas";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// Projects with skills (US5, research.md §R9) and the skills list (US6,
// FR-019a): no duplicates by key, renames show everywhere, removing a skill
// unlinks it, and both lists keep the user's order (FR-019h).

const password = "skills-password-1";
let userA: string;
let userB: string;
let tokenA: string;
let tokenB: string;

const asA = <T>(fn: Parameters<typeof withRls<T>>[1]) => withRls(tokenA, fn);
const asB = <T>(fn: Parameters<typeof withRls<T>>[1]) => withRls(tokenB, fn);

beforeAll(async () => {
  const emailA = uniqueEmail("skills-a");
  const emailB = uniqueEmail("skills-b");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(emailB, password);
  tokenA = (await signedInClient(emailA, password)).session.access_token;
  tokenB = (await signedInClient(emailB, password)).session.access_token;
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
});

const project = (overrides: Record<string, unknown> = {}) =>
  projectSchema.parse({ name: "Resume Builder", skills: [], accomplishments: [{ text: "Shipped it" }], ...overrides });

async function savedId(result: { ok: boolean; data?: { id: string } }): Promise<string> {
  expect(result).toMatchObject({ ok: true });
  return result.data!.id;
}

describe("projects and their skills", () => {
  let first: string;

  it("creates each new skill once, at the end of the list, and links it", async () => {
    first = await savedId(await asA((tx) => saveProject(tx, project({ skills: ["React", " react ", "Python"] }))));
    expect((await asA(listSkills)).map((s) => s.name)).toEqual(["React", "Python"]);
    expect((await asA((tx) => getProject(tx, first)))!.skills).toEqual(["React", "Python"]);
  });

  it("reuses an existing skill whatever its case", async () => {
    const second = await savedId(await asA((tx) => saveProject(tx, project({ name: "Second", skills: ["REACT"] }))));
    expect((await asA(listSkills)).map((s) => s.name)).toEqual(["React", "Python"]);
    expect((await asA((tx) => getProject(tx, second)))!.skills).toEqual(["React"]);
  });

  it("removing a skill from a project removes only the link", async () => {
    await asA((tx) => saveProject(tx, project({ id: first, skills: ["React"] })));
    expect((await asA((tx) => getProject(tx, first)))!.skills).toEqual(["React"]);
    expect((await asA(listSkills)).map((s) => s.name)).toEqual(["React", "Python"]);
  });

  it("moves a project up by swapping positions, keeping IDs; the first does not move up", async () => {
    const third = await savedId(await asA((tx) => saveProject(tx, project({ name: "Third" }))));
    const before = (await asA(listProjects)).map((p) => p.id);
    expect(before.at(-1)).toBe(third);

    expect(await asA((tx) => moveEntry(tx, "project", third, "up"))).toEqual({ ok: true });
    const after = (await asA(listProjects)).map((p) => p.id);
    expect(after).toEqual([before[0], third, before[1]]);

    expect(await asA((tx) => moveEntry(tx, "project", after[0], "up"))).toEqual({ ok: true });
    expect((await asA(listProjects)).map((p) => p.id)).toEqual(after);
  });

  it("rewrites the whole order, and refuses a set that is not the user's projects", async () => {
    const ids = (await asA(listProjects)).map((p) => p.id);
    const reversed = [...ids].reverse();
    expect(await asA((tx) => reorder(tx, "project", reversed))).toEqual({ ok: true });
    expect((await asA(listProjects)).map((p) => p.id)).toEqual(reversed);
    expect((await asA(listProjects)).map((p) => p.position)).toEqual([0, 1, 2]);

    expect(await asA((tx) => reorder(tx, "project", ids.slice(1)))).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await asA((tx) => reorder(tx, "project", [...ids.slice(1), crypto.randomUUID()]))).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
  });

  it("deleting a project removes its links but not the skills", async () => {
    const ids = (await asA(listProjects)).map((p) => p.id);
    const before = (await asA(listSkills)).length;
    expect(await asA((tx) => deleteEntry(tx, "project", ids[0]))).toEqual({ ok: true });
    expect(await adminDb.select().from(projectSkills).where(eq(projectSkills.projectId, ids[0]))).toHaveLength(0);
    expect((await asA(listSkills)).length).toBe(before);
  });
});

describe("skills list", () => {
  it("refuses a name already listed, ignoring case and spaces (US6-2)", async () => {
    expect(await asB((tx) => addSkill(tx, skillSchema.parse({ name: "python " })))).toMatchObject({ ok: true });
    expect(await asB((tx) => addSkill(tx, skillSchema.parse({ name: "Python" })))).toEqual({
      ok: false,
      code: "DUPLICATE_SKILL",
      field: "name",
    });
  });

  it("renames a skill everywhere it is used, and refuses a rename to another skill's name", async () => {
    const projectId = await savedId(await asB((tx) => saveProject(tx, project({ name: "Data Tool", skills: ["Pandas"] }))));
    const pandas = (await asB(listSkills)).find((s) => s.name === "Pandas")!;
    expect(
      await asB((tx) => updateSkill(tx, pandas.id, skillSchema.parse({ name: "pandas (Python)", category: "Libraries" }))),
    ).toEqual({ ok: true });
    expect((await asB((tx) => getProject(tx, projectId)))!.skills).toEqual(["pandas (Python)"]);
    expect(await asB((tx) => updateSkill(tx, pandas.id, skillSchema.parse({ name: "PYTHON" })))).toEqual({
      ok: false,
      code: "DUPLICATE_SKILL",
      field: "name",
    });
  });

  it("lists the projects a skill is used on, and deleting it unlinks them (US6-3)", async () => {
    const skill = (await asB(listSkills)).find((s) => s.name === "pandas (Python)")!;
    expect(await asB((tx) => skillDeletionImpact(tx, skill.id))).toEqual({
      ok: true,
      data: { projects: [{ id: expect.any(String), name: "Data Tool" }] },
    });
    expect(await asA((tx) => skillDeletionImpact(tx, skill.id))).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await asB((tx) => deleteSkill(tx, skill.id))).toEqual({ ok: true });
    const tool = (await asB(listProjects)).find((p) => p.name === "Data Tool")!;
    expect(tool.skills).toEqual([]);
  });

  it("reorders skills", async () => {
    await asB((tx) => addSkill(tx, skillSchema.parse({ name: "SQL" })));
    const ids = (await asB(listSkills)).map((s) => s.id);
    expect(await asB((tx) => moveEntry(tx, "skill", ids.at(-1)!, "up"))).toEqual({ ok: true });
    expect((await asB(listSkills)).map((s) => s.id)).toEqual([...ids.slice(0, -2), ids.at(-1), ids.at(-2)]);
    expect(await asB((tx) => reorder(tx, "skill", ids))).toEqual({ ok: true });
    expect((await asB(listSkills)).map((s) => s.id)).toEqual(ids);
  });

  it("refuses the 201st skill", async () => {
    const existing = (await asB(listSkills)).length;
    await adminDb.insert(skills).values(
      Array.from({ length: 200 - existing }, (_, i) => ({
        userId: userB,
        name: `Filler ${i}`,
        nameKey: `filler ${i}`,
        position: 1000 + i,
      })),
    );
    expect(await asB((tx) => addSkill(tx, skillSchema.parse({ name: "One too many" })))).toEqual({ ok: false, code: "LIMIT_REACHED" });
    expect(await asB((tx) => saveProject(tx, project({ name: "Limit", skills: ["Brand New"] })))).toEqual({
      ok: false,
      code: "LIMIT_REACHED",
    });
  });
});
