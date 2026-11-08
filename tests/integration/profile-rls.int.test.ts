import { inArray, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import {
  accomplishments,
  educationEntries,
  experienceEntries,
  profileDrafts,
  profiles,
  projectEntries,
  projectSkills,
  skills,
  transcriptCourses,
} from "@/db/schema";
import { anonClient, createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-024, FR-025, SC-004 and research.md §R1: every profile table is
// readable and writable only by its owner, enforced by the database, and a
// child row can never point at another user's parent (composite keys).

const password = "profile-rls-password-1";

type Seed = {
  experienceId: string;
  educationId: string;
  projectId: string;
  skillId: string;
};

async function seed(userId: string, tag: string): Promise<Seed> {
  await adminDb.insert(profiles).values({ userId, fullName: `Test Person ${tag}`, contactEmail: `${tag}@example.test` });
  const [exp] = await adminDb
    .insert(experienceEntries)
    .values({ userId, title: "Tester", organization: "Example Org", startMonth: "2024-01-01", isCurrent: true })
    .returning({ id: experienceEntries.id });
  const [edu] = await adminDb
    .insert(educationEntries)
    .values({ userId, school: "Example University", credential: "B.S." })
    .returning({ id: educationEntries.id });
  const [proj] = await adminDb
    .insert(projectEntries)
    .values({ userId, name: "Example Project", position: 0 })
    .returning({ id: projectEntries.id });
  const [skill] = await adminDb
    .insert(skills)
    .values({ userId, name: "Testing", nameKey: "testing", position: 0 })
    .returning({ id: skills.id });
  await adminDb.insert(accomplishments).values([
    { userId, experienceId: exp.id, text: "Did a thing", position: 0 },
    { userId, projectId: proj.id, text: "Built a thing", position: 0 },
  ]);
  await adminDb.insert(projectSkills).values({ userId, projectId: proj.id, skillId: skill.id });
  await adminDb.insert(transcriptCourses).values({ userId, educationId: edu.id, title: "Intro Course", term: "Fall 2025" });
  await adminDb.insert(profileDrafts).values({ userId, formKey: "contact", data: { fullName: "Draft" } });
  return { experienceId: exp.id, educationId: edu.id, projectId: proj.id, skillId: skill.id };
}

let userA: string;
let userB: string;
let emailA: string;
let tokenA: string;
let b: Seed;
let a: Seed;

beforeAll(async () => {
  emailA = uniqueEmail("prls-a");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(uniqueEmail("prls-b"), password);
  a = await seed(userA, "prls-a");
  b = await seed(userB, "prls-b");
  tokenA = (await signedInClient(emailA, password)).session.access_token;
});

afterAll(async () => {
  // Deleting the auth user cascades to public.users and every profile table.
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
});

const tables: Array<{ name: string; table: PgTable }> = [
  { name: "profiles", table: profiles },
  { name: "experience_entries", table: experienceEntries },
  { name: "education_entries", table: educationEntries },
  { name: "project_entries", table: projectEntries },
  { name: "accomplishments", table: accomplishments },
  { name: "skills", table: skills },
  { name: "project_skills", table: projectSkills },
  { name: "transcript_courses", table: transcriptCourses },
  { name: "profile_drafts", table: profileDrafts },
];

/** Row counts per owner, read with the privileged connection (the ground truth). */
async function countsByOwner(table: PgTable) {
  const rows = await adminDb.execute<{ user_id: string; n: number }>(
    sql`select user_id, count(*)::int as n from ${table} where user_id in (${userA}, ${userB}) group by user_id`,
  );
  return Object.fromEntries(rows.map((r) => [r.user_id, r.n]));
}

describe("row level security on every profile table", () => {
  it("is enabled on all nine tables", async () => {
    const rows = await adminDb.execute<{ tablename: string; rowsecurity: boolean }>(
      sql`select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename in ${sql.raw(
        `(${tables.map((t) => `'${t.name}'`).join(",")})`,
      )}`,
    );
    expect(rows).toHaveLength(tables.length);
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
  });

  describe.each(tables)("$name", ({ name, table }) => {
    it("lets a user read only their own rows", async () => {
      const rows = await withRls(tokenA, (tx) =>
        tx.execute<{ user_id: string }>(sql`select user_id from ${table} where user_id in (${userA}, ${userB})`),
      );
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.user_id === userA)).toBe(true);
    });

    it("does not let a user update or delete another user's rows", async () => {
      const before = await countsByOwner(table);
      const updated = await withRls(tokenA, (tx) =>
        tx.execute(sql`update ${table} set user_id = user_id where user_id = ${userB} returning 1`),
      );
      const deleted = await withRls(tokenA, (tx) => tx.execute(sql`delete from ${table} where user_id = ${userB} returning 1`));
      expect(updated).toHaveLength(0);
      expect(deleted).toHaveLength(0);
      expect(await countsByOwner(table)).toEqual(before);
    });

    it("is invisible to signed-out visitors", async () => {
      const { data } = await anonClient().from(name).select("*");
      expect(data ?? []).toHaveLength(0);
    });
  });
});

describe("inserting rows owned by someone else", () => {
  const insertsAsB: Array<[string, () => Promise<unknown>]> = [
    ["profiles", () => withRls(tokenA, (tx) => tx.insert(profiles).values({ userId: userB, fullName: "X", contactEmail: "x@example.test" }))],
    ["experience_entries", () => withRls(tokenA, (tx) => tx.insert(experienceEntries).values({ userId: userB, title: "X", organization: "Y", startMonth: "2024-01-01", isCurrent: true }))],
    ["education_entries", () => withRls(tokenA, (tx) => tx.insert(educationEntries).values({ userId: userB, school: "X", credential: "Y" }))],
    ["project_entries", () => withRls(tokenA, (tx) => tx.insert(projectEntries).values({ userId: userB, name: "X", position: 99 }))],
    ["accomplishments", () => withRls(tokenA, (tx) => tx.insert(accomplishments).values({ userId: userB, experienceId: b.experienceId, text: "X", position: 9 }))],
    ["skills", () => withRls(tokenA, (tx) => tx.insert(skills).values({ userId: userB, name: "X", nameKey: "x", position: 99 }))],
    ["project_skills", () => withRls(tokenA, (tx) => tx.insert(projectSkills).values({ userId: userB, projectId: b.projectId, skillId: b.skillId }))],
    ["transcript_courses", () => withRls(tokenA, (tx) => tx.insert(transcriptCourses).values({ userId: userB, educationId: b.educationId, title: "X", term: "Fall 2025" }))],
    ["profile_drafts", () => withRls(tokenA, (tx) => tx.insert(profileDrafts).values({ userId: userB, formKey: "experience:new", data: {} }))],
  ];

  it.each(insertsAsB)("is refused for %s", async (_name, insert) => {
    await expect(insert()).rejects.toThrow();
  });
});

describe("composite parent keys", () => {
  // Owner column says A, parent belongs to B: RLS alone would allow it.
  it("refuses an accomplishment on another user's experience entry", async () => {
    await expect(
      withRls(tokenA, (tx) => tx.insert(accomplishments).values({ userId: userA, experienceId: b.experienceId, text: "X", position: 5 })),
    ).rejects.toThrow();
  });

  it("refuses an accomplishment on another user's project", async () => {
    await expect(
      withRls(tokenA, (tx) => tx.insert(accomplishments).values({ userId: userA, projectId: b.projectId, text: "X", position: 5 })),
    ).rejects.toThrow();
  });

  it("refuses a course on another user's school", async () => {
    await expect(
      withRls(tokenA, (tx) => tx.insert(transcriptCourses).values({ userId: userA, educationId: b.educationId, title: "X", term: "Fall 2025" })),
    ).rejects.toThrow();
  });

  it("refuses linking one's own project to another user's skill", async () => {
    await expect(
      withRls(tokenA, (tx) => tx.insert(projectSkills).values({ userId: userA, projectId: a.projectId, skillId: b.skillId })),
    ).rejects.toThrow();
  });

  it("still allows the same inserts against one's own parents", async () => {
    await withRls(tokenA, async (tx) => {
      await tx.insert(accomplishments).values({ userId: userA, experienceId: a.experienceId, text: "Mine", position: 7 });
      await tx.insert(transcriptCourses).values({ educationId: a.educationId, title: "Mine", term: "Spring 2026" });
    });
    const mine = await adminDb
      .select({ id: transcriptCourses.id })
      .from(transcriptCourses)
      .where(inArray(transcriptCourses.educationId, [a.educationId]));
    expect(mine.length).toBe(2);
  });
});
