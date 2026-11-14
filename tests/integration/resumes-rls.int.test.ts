import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { generationEvents, tailoredResumes } from "@/db/schema";
import { anonClient, createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// research.md §R7, FR-035, SC-007: users can read and delete their own
// resumes and read their own generation events, but only the server writes
// them, so a resume can't be forged and the daily limit can't be reset
// through Supabase's REST API.

const password = "resumes-rls-password-1";
const jobDescription = "A fake job description. ".repeat(10);

function resumeRow(userId: string, status: "unsaved" | "saved") {
  return {
    userId,
    status,
    company: status === "saved" ? "Example Co" : null,
    jobTitle: status === "saved" ? "Example Role" : null,
    jobDescription,
    content: {},
    report: {},
    fingerprints: {},
    promptVersion: "test",
    model: "fake-model",
  };
}

let userA: string;
let userB: string;
let emailA: string;
let tokenA: string;
let resumeA: string;
let resumeB: string;

beforeAll(async () => {
  emailA = uniqueEmail("rrls-a");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(uniqueEmail("rrls-b"), password);
  [{ id: resumeA }] = await adminDb.insert(tailoredResumes).values(resumeRow(userA, "saved")).returning({ id: tailoredResumes.id });
  [{ id: resumeB }] = await adminDb.insert(tailoredResumes).values(resumeRow(userB, "saved")).returning({ id: tailoredResumes.id });
  await adminDb.insert(tailoredResumes).values([resumeRow(userA, "unsaved"), resumeRow(userB, "unsaved")]);
  const event = { outcome: "success", countsTowardLimit: true, promptVersion: "test", model: "fake-model" } as const;
  await adminDb.insert(generationEvents).values([{ userId: userA, ...event }, { userId: userB, ...event }]);
  tokenA = (await signedInClient(emailA, password)).session.access_token;
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
});

const tables = [
  { name: "tailored_resumes", table: tailoredResumes },
  { name: "generation_events", table: generationEvents },
];

describe("row level security on the resume tables", () => {
  it("is enabled on both tables", async () => {
    const rows = await adminDb.execute<{ rowsecurity: boolean }>(
      sql`select rowsecurity from pg_tables where schemaname = 'public' and tablename in ('tailored_resumes', 'generation_events')`,
    );
    expect(rows).toHaveLength(2);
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

    it("does not let a user update rows, even their own", async () => {
      const updated = await withRls(tokenA, (tx) =>
        tx.execute(sql`update ${table} set user_id = user_id where user_id in (${userA}, ${userB}) returning 1`),
      );
      expect(updated).toHaveLength(0);
    });

    it("is invisible to signed-out visitors", async () => {
      const { data } = await anonClient().from(name).select("*");
      expect(data ?? []).toHaveLength(0);
    });
  });

  it("lets a user delete their own resume but not another user's", async () => {
    const foreign = await withRls(tokenA, (tx) => tx.execute(sql`delete from tailored_resumes where id = ${resumeB} returning 1`));
    expect(foreign).toHaveLength(0);
    const own = await withRls(tokenA, (tx) => tx.execute(sql`delete from tailored_resumes where id = ${resumeA} returning 1`));
    expect(own).toHaveLength(1);
  });

  it("does not let a user delete generation events, even their own", async () => {
    const deleted = await withRls(tokenA, (tx) =>
      tx.execute(sql`delete from generation_events where user_id in (${userA}, ${userB}) returning 1`),
    );
    expect(deleted).toHaveLength(0);
  });
});

describe("only the server writes", () => {
  it("refuses a user inserting a resume, even as themselves", async () => {
    await expect(withRls(tokenA, (tx) => tx.insert(tailoredResumes).values(resumeRow(userA, "saved")))).rejects.toThrow();
  });

  it("refuses a user inserting a generation event, even as themselves", async () => {
    await expect(
      withRls(tokenA, (tx) =>
        tx.insert(generationEvents).values({ userId: userA, outcome: "success", countsTowardLimit: false, promptVersion: "x", model: "x" }),
      ),
    ).rejects.toThrow();
  });
});

describe("constraints", () => {
  it("allows only one unsaved resume per user", async () => {
    await expect(adminDb.insert(tailoredResumes).values(resumeRow(userB, "unsaved"))).rejects.toThrow();
  });

  it("requires company and job title on a saved resume", async () => {
    await expect(adminDb.insert(tailoredResumes).values({ ...resumeRow(userB, "saved"), company: null })).rejects.toThrow();
    await expect(adminDb.insert(tailoredResumes).values({ ...resumeRow(userB, "saved"), jobTitle: null })).rejects.toThrow();
  });

  it("refuses regenerates_id pointing at another user's resume", async () => {
    const [mine] = await adminDb.select({ id: tailoredResumes.id }).from(tailoredResumes).where(sql`user_id = ${userB} and status = 'saved'`);
    await adminDb.execute(sql`delete from tailored_resumes where user_id = ${userA} and status = 'unsaved'`);
    await expect(adminDb.insert(tailoredResumes).values({ ...resumeRow(userA, "unsaved"), regeneratesId: mine.id })).rejects.toThrow();
  });

  it("refuses an unknown generation outcome", async () => {
    await expect(
      adminDb.insert(generationEvents).values({ userId: userA, outcome: "made-up" as "success", countsTowardLimit: false, promptVersion: "x", model: "x" }),
    ).rejects.toThrow();
  });
});
