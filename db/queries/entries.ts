import "server-only";
import { asc, count, desc, eq, gt, inArray, lt, notInArray, sql } from "drizzle-orm";
import { LIMITS } from "@/lib/profile/constants";
import { fail, ok, type ProfileResult } from "@/lib/profile/result";
import type { AccomplishmentInput, EducationInput, EntryKind, ExperienceInput, ProjectInput } from "@/lib/profile/schemas";
import type { Tx } from "../client";
import {
  accomplishments,
  educationEntries,
  experienceEntries,
  projectEntries,
  projectSkills,
  skills,
  transcriptCourses,
} from "../schema";
import { deleteDraftsForEntry, discardDraft } from "./drafts";
import { entryTables } from "./entry-tables";
import { resolveSkills } from "./skills";

// Experience, education and project entries (US3 to US5). Every function runs
// in the caller's withRls transaction, so RLS limits it to the signed-in user's
// rows: another user's ID behaves exactly like a missing one (FR-025).
// IDs never change: edits are updates, and accomplishments keep their IDs
// (research.md §R2). Saving an entry deletes its draft in the same transaction.

export type Accomplishment = { id: string; text: string };
export type ExperienceEntry = typeof experienceEntries.$inferSelect & { accomplishments: Accomplishment[] };
export type EducationEntry = typeof educationEntries.$inferSelect;
export type ProjectEntry = typeof projectEntries.$inferSelect & {
  accomplishments: Accomplishment[];
  skills: string[];
};

type ParentColumn = typeof accomplishments.experienceId | typeof accomplishments.projectId;

// ---------------------------------------------------------------------------
// Accomplishments
// ---------------------------------------------------------------------------

async function accomplishmentsOf(tx: Tx, column: ParentColumn, parentIds: string[]) {
  if (parentIds.length === 0) return [];
  return tx
    .select({
      id: accomplishments.id,
      text: accomplishments.text,
      experienceId: accomplishments.experienceId,
      projectId: accomplishments.projectId,
    })
    .from(accomplishments)
    .where(inArray(column, parentIds))
    .orderBy(asc(accomplishments.position));
}

/** True when every bullet that carries an ID already belongs to this entry. */
async function ownsAccomplishments(tx: Tx, column: ParentColumn, parentId: string | undefined, items: AccomplishmentInput[]) {
  const sent = items.flatMap((item) => (item.id ? [item.id] : []));
  if (sent.length === 0) return true;
  if (!parentId) return false;
  const existing = new Set((await accomplishmentsOf(tx, column, [parentId])).map((row) => row.id));
  return sent.every((id) => existing.has(id));
}

/**
 * Makes the entry's bullets match `items`: updates those with an ID, inserts
 * those without, deletes the omitted ones, and sets positions by order.
 */
async function writeAccomplishments(
  tx: Tx,
  parent: { experienceId: string } | { projectId: string },
  items: AccomplishmentInput[],
) {
  const column = "experienceId" in parent ? accomplishments.experienceId : accomplishments.projectId;
  const parentId = "experienceId" in parent ? parent.experienceId : parent.projectId;
  const kept = items.flatMap((item) => (item.id ? [item.id] : []));
  await tx
    .delete(accomplishments)
    .where(kept.length > 0 ? sql`${column} = ${parentId} and ${notInArray(accomplishments.id, kept)}` : eq(column, parentId));
  for (const [position, item] of items.entries()) {
    if (item.id) {
      await tx.update(accomplishments).set({ text: item.text, position, updatedAt: new Date() }).where(eq(accomplishments.id, item.id));
    } else {
      await tx.insert(accomplishments).values({ ...parent, text: item.text, position });
    }
  }
}

async function entryCount(tx: Tx, kind: EntryKind): Promise<number> {
  const [row] = await tx.select({ n: count() }).from(entryTables[kind]);
  return row.n;
}

async function exists(tx: Tx, kind: EntryKind, id: string): Promise<boolean> {
  const table = entryTables[kind];
  const rows = await tx.select({ id: table.id }).from(table).where(eq(table.id, id)).limit(1);
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Experience (US3). Order: current first, then most recent (FR-019g).
// ---------------------------------------------------------------------------

export async function listExperience(tx: Tx): Promise<ExperienceEntry[]> {
  const rows = await tx
    .select()
    .from(experienceEntries)
    .orderBy(
      desc(experienceEntries.isCurrent),
      sql`${experienceEntries.endMonth} desc nulls first`,
      desc(experienceEntries.startMonth),
      asc(experienceEntries.createdAt),
    );
  const bullets = await accomplishmentsOf(
    tx,
    accomplishments.experienceId,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    ...row,
    accomplishments: bullets.filter((b) => b.experienceId === row.id).map(({ id, text }) => ({ id, text })),
  }));
}

export async function getExperience(tx: Tx, id: string): Promise<ExperienceEntry | null> {
  const [row] = await tx.select().from(experienceEntries).where(eq(experienceEntries.id, id));
  if (!row) return null;
  const bullets = await accomplishmentsOf(tx, accomplishments.experienceId, [id]);
  return { ...row, accomplishments: bullets.map(({ id: bulletId, text }) => ({ id: bulletId, text })) };
}

export async function saveExperience(tx: Tx, input: ExperienceInput): Promise<ProfileResult<{ id: string }>> {
  const { id: givenId, accomplishments: items, ...fields } = input;
  if (givenId && !(await exists(tx, "experience", givenId))) return fail("NOT_FOUND");
  if (!(await ownsAccomplishments(tx, accomplishments.experienceId, givenId, items))) return fail("NOT_FOUND");

  let id = givenId;
  if (id) {
    await tx.update(experienceEntries).set({ ...fields, updatedAt: new Date() }).where(eq(experienceEntries.id, id));
  } else {
    if ((await entryCount(tx, "experience")) >= LIMITS.entries) return fail("LIMIT_REACHED");
    [{ id }] = await tx.insert(experienceEntries).values(fields).returning({ id: experienceEntries.id });
  }
  await writeAccomplishments(tx, { experienceId: id }, items);
  await discardDraft(tx, givenId ? `experience:${givenId}` : "experience:new");
  return ok({ id });
}

// ---------------------------------------------------------------------------
// Education (US4). Order: in progress (no end, or a future end) first.
// ---------------------------------------------------------------------------

export async function listEducation(tx: Tx): Promise<EducationEntry[]> {
  return tx
    .select()
    .from(educationEntries)
    .orderBy(
      sql`(${educationEntries.endMonth} is null or ${educationEntries.endMonth} > date_trunc('month', current_date)) desc`,
      sql`${educationEntries.endMonth} desc nulls first`,
      sql`${educationEntries.startMonth} desc nulls last`,
      asc(educationEntries.createdAt),
    );
}

export async function getEducation(tx: Tx, id: string): Promise<EducationEntry | null> {
  const [row] = await tx.select().from(educationEntries).where(eq(educationEntries.id, id));
  return row ?? null;
}

export async function saveEducation(tx: Tx, input: EducationInput): Promise<ProfileResult<{ id: string }>> {
  const { id: givenId, ...fields } = input;
  let id = givenId;
  if (id) {
    const rows = await tx
      .update(educationEntries)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(educationEntries.id, id))
      .returning({ id: educationEntries.id });
    if (rows.length === 0) return fail("NOT_FOUND");
  } else {
    if ((await entryCount(tx, "education")) >= LIMITS.entries) return fail("LIMIT_REACHED");
    [{ id }] = await tx.insert(educationEntries).values(fields).returning({ id: educationEntries.id });
  }
  await discardDraft(tx, givenId ? `education:${givenId}` : "education:new");
  return ok({ id });
}

// ---------------------------------------------------------------------------
// Projects (US5). Order: the user's own (position).
// ---------------------------------------------------------------------------

async function projectSkillNames(tx: Tx, projectIds: string[]) {
  if (projectIds.length === 0) return [];
  return tx
    .select({ projectId: projectSkills.projectId, name: skills.name })
    .from(projectSkills)
    .innerJoin(skills, eq(skills.id, projectSkills.skillId))
    .where(inArray(projectSkills.projectId, projectIds))
    .orderBy(asc(skills.position));
}

export async function listProjects(tx: Tx): Promise<ProjectEntry[]> {
  const rows = await tx.select().from(projectEntries).orderBy(asc(projectEntries.position));
  const ids = rows.map((row) => row.id);
  const [bullets, names] = [await accomplishmentsOf(tx, accomplishments.projectId, ids), await projectSkillNames(tx, ids)];
  return rows.map((row) => ({
    ...row,
    accomplishments: bullets.filter((b) => b.projectId === row.id).map(({ id, text }) => ({ id, text })),
    skills: names.filter((n) => n.projectId === row.id).map((n) => n.name),
  }));
}

export async function getProject(tx: Tx, id: string): Promise<ProjectEntry | null> {
  const [row] = await tx.select().from(projectEntries).where(eq(projectEntries.id, id));
  if (!row) return null;
  const bullets = await accomplishmentsOf(tx, accomplishments.projectId, [id]);
  const names = await projectSkillNames(tx, [id]);
  return {
    ...row,
    accomplishments: bullets.map(({ id: bulletId, text }) => ({ id: bulletId, text })),
    skills: names.map((n) => n.name),
  };
}

export async function saveProject(tx: Tx, input: ProjectInput): Promise<ProfileResult<{ id: string }>> {
  const { id: givenId, accomplishments: items, skills: skillNames, ...fields } = input;
  if (givenId && !(await exists(tx, "project", givenId))) return fail("NOT_FOUND");
  if (!(await ownsAccomplishments(tx, accomplishments.projectId, givenId, items))) return fail("NOT_FOUND");
  if (!givenId && (await entryCount(tx, "project")) >= LIMITS.entries) return fail("LIMIT_REACHED");

  const resolved = await resolveSkills(tx, skillNames);
  if (!resolved.ok) return resolved;

  let id = givenId;
  if (id) {
    await tx.update(projectEntries).set({ ...fields, updatedAt: new Date() }).where(eq(projectEntries.id, id));
  } else {
    const [last] = await tx.select({ max: sql<number | null>`max(${projectEntries.position})` }).from(projectEntries);
    [{ id }] = await tx
      .insert(projectEntries)
      .values({ ...fields, position: (last.max ?? -1) + 1 })
      .returning({ id: projectEntries.id });
  }
  await writeAccomplishments(tx, { projectId: id }, items);

  // The project's skills become exactly the resolved set.
  await tx.delete(projectSkills).where(eq(projectSkills.projectId, id));
  const skillIds = resolved.data?.ids ?? [];
  if (skillIds.length > 0) await tx.insert(projectSkills).values(skillIds.map((skillId) => ({ projectId: id, skillId })));

  await discardDraft(tx, givenId ? `project:${givenId}` : "project:new");
  return ok({ id });
}

// ---------------------------------------------------------------------------
// Ordering for projects and skills (FR-019h, research.md §R8). Positions are
// unique per user but deferrable, so swapping inside the transaction is fine.
// ---------------------------------------------------------------------------

export type OrderedKind = "project" | "skill";

const orderedTables = { project: projectEntries, skill: skills } as const;

/** Swaps the item with its neighbor. Moving past either end does nothing. */
export async function moveEntry(tx: Tx, kind: OrderedKind, id: string, direction: "up" | "down"): Promise<ProfileResult> {
  const table = orderedTables[kind];
  const [item] = await tx.select({ position: table.position }).from(table).where(eq(table.id, id));
  if (!item) return fail("NOT_FOUND");
  const [neighbor] = await tx
    .select({ id: table.id, position: table.position })
    .from(table)
    .where(direction === "up" ? lt(table.position, item.position) : gt(table.position, item.position))
    .orderBy(direction === "up" ? desc(table.position) : asc(table.position))
    .limit(1);
  if (!neighbor) return ok();
  await tx.update(table).set({ position: neighbor.position }).where(eq(table.id, id));
  await tx.update(table).set({ position: item.position }).where(eq(table.id, neighbor.id));
  return ok();
}

/** Rewrites positions 0..n-1. `orderedIds` must be exactly the user's items. */
export async function reorder(tx: Tx, kind: OrderedKind, orderedIds: string[]): Promise<ProfileResult> {
  const table = orderedTables[kind];
  const current = (await tx.select({ id: table.id }).from(table)).map((row) => row.id);
  const given = new Set(orderedIds);
  if (given.size !== orderedIds.length || given.size !== current.length || !current.every((id) => given.has(id))) {
    return fail("NOT_FOUND");
  }
  for (const [position, id] of orderedIds.entries()) {
    await tx.update(table).set({ position }).where(eq(table.id, id));
  }
  return ok();
}

// ---------------------------------------------------------------------------
// Deleting (FR-014, FR-015)
// ---------------------------------------------------------------------------

/** Deletes an entry (cascading to its bullets, courses and links) and its draft. */
export async function deleteEntry(tx: Tx, kind: EntryKind, id: string): Promise<ProfileResult> {
  const table = entryTables[kind];
  const rows = await tx.delete(table).where(eq(table.id, id)).returning({ id: table.id });
  if (rows.length === 0) return fail("NOT_FOUND");
  await deleteDraftsForEntry(tx, kind, id);
  return ok();
}

/** What else a deletion removes, for the confirm panel: an education entry's courses. */
export async function entryDeletionImpact(tx: Tx, kind: EntryKind, id: string): Promise<ProfileResult<{ courses: number }>> {
  if (!(await exists(tx, kind, id))) return fail("NOT_FOUND");
  if (kind !== "education") return ok({ courses: 0 });
  const [row] = await tx.select({ n: count() }).from(transcriptCourses).where(eq(transcriptCourses.educationId, id));
  return ok({ courses: row.n });
}
