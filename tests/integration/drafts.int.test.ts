import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { deleteDraftsForEntry, discardDraft, getDraft, saveDraft } from "@/db/queries/drafts";
import { experienceEntries, profileDrafts } from "@/db/schema";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// Drafts (FR-012c, research.md §R3): what the user types is kept as-is, even
// when invalid; drafts never point at another user's entry; size is capped.

const password = "drafts-password-1";
let userA: string;
let userB: string;
let tokenA: string;
let ownExperienceId: string;
let otherExperienceId: string;

const asA = <T>(fn: Parameters<typeof withRls<T>>[1]) => withRls(tokenA, fn);

beforeAll(async () => {
  const emailA = uniqueEmail("drafts-a");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(uniqueEmail("drafts-b"), password);
  tokenA = (await signedInClient(emailA, password)).session.access_token;
  const [own] = await adminDb
    .insert(experienceEntries)
    .values({ userId: userA, title: "Tester", organization: "Example Org", startMonth: "2024-01-01", isCurrent: true })
    .returning({ id: experienceEntries.id });
  const [other] = await adminDb
    .insert(experienceEntries)
    .values({ userId: userB, title: "Tester", organization: "Example Org", startMonth: "2024-01-01", isCurrent: true })
    .returning({ id: experienceEntries.id });
  ownExperienceId = own.id;
  otherExperienceId = other.id;
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
});

async function draftRows(formKey: string) {
  return adminDb
    .select()
    .from(profileDrafts)
    .where(and(eq(profileDrafts.userId, userA), eq(profileDrafts.formKey, formKey)));
}

describe("saveDraft", () => {
  it("upserts one draft per form, keeping the latest values", async () => {
    expect(await asA((tx) => saveDraft(tx, "contact", { fullName: "Avery" }))).toEqual({ ok: true });
    expect(await asA((tx) => saveDraft(tx, "contact", { fullName: "Avery Example" }))).toEqual({ ok: true });
    const rows = await draftRows("contact");
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toEqual({ fullName: "Avery Example" });
  });

  it("stores values that would fail the field checks (US2-8)", async () => {
    const values = { fullName: "", contactEmail: "not-an-email", phone: "12", isCurrent: true, skills: ["React", ""] };
    expect(await asA((tx) => saveDraft(tx, "contact", values))).toEqual({ ok: true });
    expect((await draftRows("contact"))[0].data).toEqual(values);
  });

  it("accepts a draft for the user's own entry and for a new one", async () => {
    expect(await asA((tx) => saveDraft(tx, `experience:${ownExperienceId}`, { title: "Edited" }))).toEqual({ ok: true });
    expect(await asA((tx) => saveDraft(tx, "experience:new", { title: "New" }))).toEqual({ ok: true });
  });

  it("treats another user's entry like one that does not exist (FR-025)", async () => {
    const foreign = await asA((tx) => saveDraft(tx, `experience:${otherExperienceId}`, { title: "X" }));
    const missing = await asA((tx) => saveDraft(tx, "experience:00000000-0000-4000-8000-000000000000", { title: "X" }));
    expect(foreign).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(missing).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await draftRows(`experience:${otherExperienceId}`)).toHaveLength(0);
  });

  it("refuses form keys that are not a known form", async () => {
    for (const key of ["", "resume", "experience:", "experience:not-a-uuid", "skill:new", "contact:extra"]) {
      expect(await asA((tx) => saveDraft(tx, key, { a: "b" }))).toEqual({ ok: false, code: "NOT_FOUND" });
    }
  });

  it("refuses a single value over 2,000 characters", async () => {
    const result = await asA((tx) => saveDraft(tx, "contact", { fullName: "a".repeat(2001) }));
    expect(result).toMatchObject({ ok: false, code: "TOO_LONG" });
  });

  it("refuses a draft over 32 KB in total", async () => {
    const values = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`field${i}`, "a".repeat(2000)]));
    expect(await asA((tx) => saveDraft(tx, "contact", values))).toMatchObject({ ok: false, code: "TOO_LONG" });
  });

  it("refuses values that are not strings, booleans or string lists", async () => {
    const result = await asA((tx) => saveDraft(tx, "contact", { nested: { a: 1 } } as never));
    expect(result.ok).toBe(false);
  });
});

describe("getDraft, discardDraft and deleteDraftsForEntry", () => {
  it("reads back the user's draft, or null", async () => {
    await asA((tx) => saveDraft(tx, "education:new", { school: "Example University" }));
    expect(await asA((tx) => getDraft(tx, "education:new"))).toEqual({ school: "Example University" });
    expect(await asA((tx) => getDraft(tx, "project:new"))).toBeNull();
  });

  it("deletes a draft on discard", async () => {
    await asA((tx) => saveDraft(tx, "project:new", { name: "Thing" }));
    await asA((tx) => discardDraft(tx, "project:new"));
    expect(await draftRows("project:new")).toHaveLength(0);
  });

  it("deletes the draft that belongs to an entry", async () => {
    await asA((tx) => saveDraft(tx, `experience:${ownExperienceId}`, { title: "Edited again" }));
    await asA((tx) => deleteDraftsForEntry(tx, "experience", ownExperienceId));
    expect(await draftRows(`experience:${ownExperienceId}`)).toHaveLength(0);
  });
});
