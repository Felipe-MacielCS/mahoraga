import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { users } from "@/db/schema";
import { performTakeover } from "@/lib/auth/takeover.server";
import { anonClient, createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

const created: string[] = [];

afterAll(async () => {
  await Promise.all(created.map(deleteUser));
});

describe("Supabase behavior the plan depends on (research.md §R1)", () => {
  it("(a) marks the email confirmed at sign-up when confirmations are off", async () => {
    const { data, error } = await anonClient().auth.signUp({ email: uniqueEmail("confirm"), password: "confirm-check-pw" });
    expect(error).toBeNull();
    if (data.user) created.push(data.user.id);
    console.info(`[R1a] email_confirmed_at after sign-up: ${data.user?.email_confirmed_at ?? "null"}`);
    // This is why Supabase's own flag can't tell "inbox proven" apart and the
    // app keeps users.email_verified instead.
    expect(data.user?.email_confirmed_at).toBeTruthy();
  });
});

describe("performTakeover (FR-011, SC-007)", () => {
  it("disables the old password and ends every other session", async () => {
    const email = uniqueEmail("takeover");
    const oldPassword = "attacker-password-1";
    const id = await createPasswordUser(email, oldPassword);
    created.push(id);
    await adminDb.update(users).set({ passwordSet: true }).where(eq(users.id, id));

    // Another browser that signed in with the unverified password.
    const other = await signedInClient(email, oldPassword);
    // Stands in for the session the Google sign-in just created.
    const current = await signedInClient(email, oldPassword);

    await performTakeover(id, current.client);

    const retry = await anonClient().auth.signInWithPassword({ email, password: oldPassword });
    expect(retry.error).not.toBeNull();

    const otherSession = await anonClient().auth.getUser(other.session.access_token);
    expect(otherSession.error).not.toBeNull();
    const otherRefresh = await anonClient().auth.refreshSession({ refresh_token: other.session.refresh_token });
    expect(otherRefresh.error).not.toBeNull();

    const currentSession = await current.client.auth.getUser();
    expect(currentSession.error).toBeNull();

    const [row] = await adminDb.select().from(users).where(eq(users.id, id));
    expect(row.passwordSet).toBe(false);
  });
});
