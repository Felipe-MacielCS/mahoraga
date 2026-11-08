import "server-only";
import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import { LIMITS } from "@/lib/profile/constants";
import { fail, ok, type ProfileResult } from "@/lib/profile/result";
import type { SkillInput } from "@/lib/profile/schemas";
import { skillKey } from "@/lib/profile/skill-key";
import type { Tx } from "../client";
import { projectEntries, projectSkills, skills } from "../schema";

// Skills (US6) and the skills linked to projects (US5, research.md §R9). Every
// function runs in the caller's withRls transaction, so RLS limits it to the
// signed-in user's rows. A name's key (lib/profile/skill-key.ts) is unique per
// user, so "React" and " react " are one skill (FR-019a).

export type Skill = {
  id: string;
  name: string;
  category: string | null;
  position: number;
  /** Projects that list this skill, so removing it can warn (US6-3). */
  projects: { id: string; name: string }[];
};

/** The user's skills in their chosen order, each with the projects using it. */
export async function listSkills(tx: Tx): Promise<Skill[]> {
  const rows = await tx
    .select({ id: skills.id, name: skills.name, category: skills.category, position: skills.position })
    .from(skills)
    .orderBy(asc(skills.position));
  const links = await tx
    .select({ skillId: projectSkills.skillId, id: projectEntries.id, name: projectEntries.name })
    .from(projectSkills)
    .innerJoin(projectEntries, eq(projectEntries.id, projectSkills.projectId))
    .orderBy(asc(projectEntries.position));
  return rows.map((row) => ({
    ...row,
    projects: links.filter((link) => link.skillId === row.id).map(({ id, name }) => ({ id, name })),
  }));
}

async function skillCount(tx: Tx): Promise<number> {
  const [row] = await tx.select({ n: count() }).from(skills);
  return row.n;
}

/** The position after the last skill. */
async function nextPosition(tx: Tx): Promise<number> {
  const [row] = await tx.select({ max: sql<number | null>`max(${skills.position})` }).from(skills);
  return (row.max ?? -1) + 1;
}

/**
 * The IDs of the named skills, creating the missing ones at the end of the
 * list (research.md §R9). Names are matched by key; a new skill keeps the
 * name as first typed. LIMIT_REACHED if creating them would pass 200.
 */
export async function resolveSkills(tx: Tx, names: string[]): Promise<ProfileResult<{ ids: string[] }>> {
  const byKey = new Map<string, string>();
  for (const name of names) {
    const key = skillKey(name);
    if (!byKey.has(key)) byKey.set(key, name.trim());
  }
  if (byKey.size === 0) return ok({ ids: [] });

  const keys = [...byKey.keys()];
  const existing = await tx.select({ id: skills.id, nameKey: skills.nameKey }).from(skills).where(inArray(skills.nameKey, keys));
  const missing = keys.filter((key) => !existing.some((row) => row.nameKey === key));
  if (missing.length > 0) {
    if ((await skillCount(tx)) + missing.length > LIMITS.skills) return fail("LIMIT_REACHED");
    let position = await nextPosition(tx);
    for (const key of missing) {
      await tx
        .insert(skills)
        .values({ name: byKey.get(key)!, nameKey: key, position: position++ })
        .onConflictDoNothing({ target: [skills.userId, skills.nameKey] });
    }
  }
  const rows = await tx.select({ id: skills.id, nameKey: skills.nameKey }).from(skills).where(inArray(skills.nameKey, keys));
  return ok({ ids: keys.map((key) => rows.find((row) => row.nameKey === key)!.id) });
}

/** Whether another of the user's skills already has this name's key. */
async function isDuplicate(tx: Tx, key: string, exceptId?: string): Promise<boolean> {
  const rows = await tx
    .select({ id: skills.id })
    .from(skills)
    .where(exceptId ? and(eq(skills.nameKey, key), ne(skills.id, exceptId)) : eq(skills.nameKey, key))
    .limit(1);
  return rows.length > 0;
}

/** Adds a skill at the end of the list (US6-1). */
export async function addSkill(tx: Tx, input: SkillInput): Promise<ProfileResult<{ id: string }>> {
  const key = skillKey(input.name);
  if (await isDuplicate(tx, key)) return fail("DUPLICATE_SKILL", "name");
  if ((await skillCount(tx)) >= LIMITS.skills) return fail("LIMIT_REACHED");
  const [row] = await tx
    .insert(skills)
    .values({ name: input.name, nameKey: key, category: input.category, position: await nextPosition(tx) })
    .returning({ id: skills.id });
  return ok({ id: row.id });
}

/** Renames or recategorizes a skill; every project shows the new name (one row). */
export async function updateSkill(tx: Tx, id: string, input: SkillInput): Promise<ProfileResult> {
  const key = skillKey(input.name);
  if (await isDuplicate(tx, key, id)) return fail("DUPLICATE_SKILL", "name");
  const rows = await tx
    .update(skills)
    .set({ name: input.name, nameKey: key, category: input.category, updatedAt: new Date() })
    .where(eq(skills.id, id))
    .returning({ id: skills.id });
  return rows.length > 0 ? ok() : fail("NOT_FOUND");
}

/** The projects that would lose this skill if it were removed (US6-3). */
export async function skillDeletionImpact(tx: Tx, id: string): Promise<ProfileResult<{ projects: { id: string; name: string }[] }>> {
  const [skill] = await tx.select({ id: skills.id }).from(skills).where(eq(skills.id, id));
  if (!skill) return fail("NOT_FOUND");
  const projects = await tx
    .select({ id: projectEntries.id, name: projectEntries.name })
    .from(projectSkills)
    .innerJoin(projectEntries, eq(projectEntries.id, projectSkills.projectId))
    .where(eq(projectSkills.skillId, id))
    .orderBy(asc(projectEntries.position));
  return ok({ projects });
}

/** Removes the skill and its project links (cascade); the projects stay. */
export async function deleteSkill(tx: Tx, id: string): Promise<ProfileResult> {
  const rows = await tx.delete(skills).where(eq(skills.id, id)).returning({ id: skills.id });
  return rows.length > 0 ? ok() : fail("NOT_FOUND");
}
