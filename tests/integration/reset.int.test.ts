import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { consumePasswordReset, hasPasswordByEmail, markPasswordSet, startPasswordReset } from "@/db/queries/users";
import { users } from "@/db/schema";
import { createPasswordUser, deleteUser, uniqueEmail } from "../helpers/supabase";

let withPassword: string;
let googleOnly: string;
let emailWithPassword: string;
let emailGoogleOnly: string;

beforeAll(async () => {
  emailWithPassword = uniqueEmail("reset-pw");
  emailGoogleOnly = uniqueEmail("reset-google");
  withPassword = await createPasswordUser(emailWithPassword, "reset-int-password");
  await markPasswordSet(withPassword);
  // Created outside the app's sign-up, so password_set stays false: the same
  // flags a Google-only account has.
  googleOnly = await createPasswordUser(emailGoogleOnly, "unused-password-1");
});

afterAll(async () => {
  await Promise.all([deleteUser(withPassword), deleteUser(googleOnly)]);
});

const row = async (id: string) => (await adminDb.select().from(users).where(eq(users.id, id)))[0];

describe("hasPasswordByEmail (FR-017)", () => {
  it("is true for an account with an app password, ignoring case and spaces", async () => {
    expect(await hasPasswordByEmail(emailWithPassword)).toBe(true);
    expect(await hasPasswordByEmail(`  ${emailWithPassword.toUpperCase()} `)).toBe(true);
  });

  it("is false for a Google-only account and for unknown addresses", async () => {
    expect(await hasPasswordByEmail(emailGoogleOnly)).toBe(false);
    expect(await hasPasswordByEmail(uniqueEmail("nobody"))).toBe(false);
  });
});

describe("reset window (FR-016, FR-017)", () => {
  it("startPasswordReset verifies the email and opens a ~15 minute window", async () => {
    await startPasswordReset(withPassword);
    const r = await row(withPassword);
    expect(r.emailVerified).toBe(true);
    const minutes = ((r.passwordResetUntil?.getTime() ?? 0) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  it("consumePasswordReset succeeds once, then refuses", async () => {
    await startPasswordReset(withPassword);
    expect(await consumePasswordReset(withPassword)).toBe(true);
    expect(await consumePasswordReset(withPassword)).toBe(false);
    expect((await row(withPassword)).passwordResetUntil).toBeNull();
  });

  it("refuses when no window was ever opened (a normal session can't set a password)", async () => {
    expect(await consumePasswordReset(googleOnly)).toBe(false);
  });

  it("refuses an expired window", async () => {
    await startPasswordReset(withPassword);
    await adminDb
      .update(users)
      .set({ passwordResetUntil: new Date(Date.now() - 60_000) })
      .where(eq(users.id, withPassword));
    expect(await consumePasswordReset(withPassword)).toBe(false);
  });
});
