import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { renameSaved, saveUnsaved, upsertUnsaved, type NewResume } from "@/db/queries/resumes";
import { tailoredResumes } from "@/db/schema";
import { createPasswordUser, deleteUser, uniqueEmail } from "../helpers/supabase";

// FR-028, FR-031, FR-031b, US4-4 and the spec's "Two tabs" edge case.

const password = "resume-limit-password-1";

let userId: string;

function resume(text: string, regeneratesId: string | null = null): NewResume {
  return {
    jobDescription: `${text} `.repeat(60),
    suggestedCompany: "Suggested Co",
    suggestedJobTitle: "Suggested Role",
    content: { sectionOrder: [], experience: [], projects: [], education: [], skills: [] },
    report: { unmet: [], notChecked: [], suggestions: [] },
    fingerprints: {},
    regeneratesId,
    promptVersion: "test",
    model: "fake-model",
  };
}

beforeAll(async () => {
  userId = await createPasswordUser(uniqueEmail("rlimit"), password);
});

afterAll(async () => {
  await deleteUser(userId);
});

beforeEach(async () => {
  await adminDb.delete(tailoredResumes).where(eq(tailoredResumes.userId, userId));
});

async function savedRows() {
  return adminDb
    .select()
    .from(tailoredResumes)
    .where(and(eq(tailoredResumes.userId, userId), eq(tailoredResumes.status, "saved")));
}

describe("saving resumes", () => {
  it("saves the unsaved resume under a company and job title", async () => {
    const id = await upsertUnsaved(userId, resume("first"));
    const result = await saveUnsaved(userId, id, { company: "Acme", jobTitle: "Intern" });
    expect(result).toEqual({ ok: true, id });
    expect(await savedRows()).toMatchObject([{ id, company: "Acme", jobTitle: "Intern", status: "saved" }]);
  });

  it("saving the same resume twice leaves one saved resume (Two tabs)", async () => {
    const id = await upsertUnsaved(userId, resume("first"));
    const [a, b] = await Promise.all([
      saveUnsaved(userId, id, { company: "Acme", jobTitle: "Intern" }),
      saveUnsaved(userId, id, { company: "Acme", jobTitle: "Intern" }),
    ]);
    expect(a).toEqual({ ok: true, id });
    expect(b).toEqual({ ok: true, id });
    expect(await savedRows()).toHaveLength(1);
  });

  it("refuses the 101st saved resume (FR-031) but still saves a regeneration of one of them", async () => {
    await adminDb.insert(tailoredResumes).values(
      Array.from({ length: 100 }, (_, i) => ({
        userId,
        status: "saved",
        company: `Company ${i}`,
        jobTitle: "Role",
        ...resume(`old ${i}`),
      })),
    );
    const extra = await upsertUnsaved(userId, resume("extra"));
    expect(await saveUnsaved(userId, extra, { company: "New", jobTitle: "Role" })).toEqual({ ok: false, code: "SAVED_LIMIT" });

    const [target] = await savedRows();
    const regeneration = await upsertUnsaved(userId, resume("regenerated", target.id));
    expect(await saveUnsaved(userId, regeneration, { company: "Ignored", jobTitle: "Ignored" })).toEqual({ ok: true, id: target.id });
    expect(await savedRows()).toHaveLength(100);
  });

  it("saving a regeneration replaces the saved resume's content and keeps its id, company and title (FR-031b)", async () => {
    const id = await upsertUnsaved(userId, resume("original"));
    await saveUnsaved(userId, id, { company: "Acme", jobTitle: "Intern" });
    const regeneration = await upsertUnsaved(userId, { ...resume("regenerated", id), report: { unmet: [{ text: "Docker", kind: "preferred" }], notChecked: [], suggestions: [] } });
    const result = await saveUnsaved(userId, regeneration, { company: "Other", jobTitle: "Other" });
    expect(result).toEqual({ ok: true, id });

    const rows = await adminDb.select().from(tailoredResumes).where(eq(tailoredResumes.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id, company: "Acme", jobTitle: "Intern", status: "saved" });
    expect(rows[0].jobDescription).toContain("regenerated");
    expect(rows[0].report).toEqual({ unmet: [{ text: "Docker", kind: "preferred" }], notChecked: [], suggestions: [] });
  });

  it("renaming changes only the company and job title (US4-4)", async () => {
    const id = await upsertUnsaved(userId, resume("first"));
    await saveUnsaved(userId, id, { company: "Acme", jobTitle: "Intern" });
    const [before] = await savedRows();
    expect(await renameSaved(userId, id, { company: "Acme Robotics", jobTitle: "Software Intern" })).toBe(true);
    const [after] = await savedRows();
    expect(after).toMatchObject({ company: "Acme Robotics", jobTitle: "Software Intern" });
    expect(after.content).toEqual(before.content);
    expect(after.createdAt).toEqual(before.createdAt);
  });

  it("does not save or rename another user's resume", async () => {
    const otherId = await createPasswordUser(uniqueEmail("rlimit-other"), password);
    try {
      const id = await upsertUnsaved(otherId, resume("theirs"));
      expect(await saveUnsaved(userId, id, { company: "X", jobTitle: "Y" })).toEqual({ ok: false, code: "NOT_FOUND" });
      await saveUnsaved(otherId, id, { company: "Theirs", jobTitle: "Theirs" });
      expect(await renameSaved(userId, id, { company: "Mine", jobTitle: "Mine" })).toBe(false);
    } finally {
      await deleteUser(otherId);
    }
  });
});
