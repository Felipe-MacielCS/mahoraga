import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { advanceSetupProgress, getProfile, saveContact } from "@/db/queries/profile";
import { getAuthFlags, markProfileSetupComplete } from "@/db/queries/users";
import { users } from "@/db/schema";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// Setup progress (US2, FR-010 to FR-012b). The advanceSetup action is a thin
// wrapper over advanceSetupProgress + markProfileSetupComplete; a Server
// Action can't run outside a request, so these call the queries directly.

const password = "setup-progress-password-1";
let userA: string;
let userB: string;
let tokenA: string;
let tokenB: string;

const contact = {
  fullName: "Avery Example",
  preferredName: null,
  contactEmail: "avery@example.test",
  phone: null,
  linkedinUrl: null,
  githubUrl: null,
  websiteUrl: null,
};

beforeAll(async () => {
  const emailA = uniqueEmail("setup-a");
  const emailB = uniqueEmail("setup-b");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(emailB, password);
  tokenA = (await signedInClient(emailA, password)).session.access_token;
  tokenB = (await signedInClient(emailB, password)).session.access_token;
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
});

describe("advanceSetupProgress", () => {
  it("returns NOT_FOUND before contact details are saved", async () => {
    expect(await withRls(tokenB, (tx) => advanceSetupProgress(tx, "experience", true))).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
  });

  it("walks every step, recording skips, and reports the next step", async () => {
    await withRls(tokenA, (tx) => saveContact(tx, contact, { inSetup: true }));
    const walk: [string, boolean, string | null][] = [
      ["experience", false, "education"],
      ["education", true, "projects"],
      ["projects", true, "skills"],
      ["skills", false, "transcript"],
      ["transcript", true, null],
    ];
    for (const [from, skipped, next] of walk) {
      const result = await withRls(tokenA, (tx) => advanceSetupProgress(tx, from, skipped));
      expect(result).toEqual({ ok: true, data: { next } });
    }
    const profile = await withRls(tokenA, getProfile);
    expect(profile).toMatchObject({ setupStep: "transcript", skippedSteps: ["education", "projects", "transcript"] });
  });

  it("removes a step from the skipped list when it is finished later, without moving back", async () => {
    expect(await withRls(tokenA, (tx) => advanceSetupProgress(tx, "education", false))).toEqual({
      ok: true,
      data: { next: "projects" },
    });
    const profile = await withRls(tokenA, getProfile);
    expect(profile).toMatchObject({ setupStep: "transcript", skippedSteps: ["projects", "transcript"] });
  });

  it("refuses contact, unknown steps and steps not reached yet", async () => {
    expect(await withRls(tokenA, (tx) => advanceSetupProgress(tx, "contact", true))).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await withRls(tokenA, (tx) => advanceSetupProgress(tx, "resume", false))).toEqual({ ok: false, code: "NOT_FOUND" });

    await withRls(tokenB, (tx) => saveContact(tx, contact, { inSetup: true }));
    expect(await withRls(tokenB, (tx) => advanceSetupProgress(tx, "skills", false))).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await withRls(tokenB, getProfile)).toMatchObject({ setupStep: "experience", skippedSteps: [] });
  });
});

describe("markProfileSetupComplete", () => {
  it("sets the flag that post-sign-in routing reads (FR-011, FR-012b)", async () => {
    expect((await getAuthFlags(tokenA))?.profileSetupComplete).toBe(false);
    await markProfileSetupComplete(userA);
    expect((await getAuthFlags(tokenA))?.profileSetupComplete).toBe(true);
    // Only that user changes.
    expect((await getAuthFlags(tokenB))?.profileSetupComplete).toBe(false);
  });

  it("cannot be set by the user through their own client (no update policy)", async () => {
    const emailC = uniqueEmail("setup-c");
    const userC = await createPasswordUser(emailC, password);
    try {
      const { client, session } = await signedInClient(emailC, password);
      await client.from("users").update({ profile_setup_complete: true }).eq("id", userC);
      // Either refused outright or filtered to zero rows; both leave it false.
      await withRls(session.access_token, (tx) =>
        tx.update(users).set({ profileSetupComplete: true }).where(eq(users.id, userC)),
      ).catch(() => undefined);
      const [row] = await adminDb.select().from(users).where(eq(users.id, userC));
      expect(row.profileSetupComplete).toBe(false);
    } finally {
      await deleteUser(userC);
    }
  });
});
