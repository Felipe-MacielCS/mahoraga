import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { authRateLimits, users } from "@/db/schema";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// research.md §R9: RLS must apply to Drizzle queries made for a user, and no
// user may read or change another user's row or the rate-limit table.

const password = "rls-test-password-1";
let userA: string;
let userB: string;
let emailA: string;

beforeAll(async () => {
  emailA = uniqueEmail("rls-a");
  userA = await createPasswordUser(emailA, password);
  userB = await createPasswordUser(uniqueEmail("rls-b"), password);
});

afterAll(async () => {
  await Promise.all([deleteUser(userA), deleteUser(userB)]);
  await adminDb.delete(authRateLimits).where(eq(authRateLimits.key, "rls-probe"));
});

describe("public.users", () => {
  it("gets exactly one row with defaults for every new auth user", async () => {
    const rows = await adminDb.select().from(users).where(eq(users.id, userA));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      profileSetupComplete: false,
      passwordSet: false,
      emailVerified: false,
      firstSignedInAt: null,
      passwordResetUntil: null,
    });
  });

  it("lets withRls read only the caller's own row", async () => {
    const { session } = await signedInClient(emailA, password);
    const rows = await withRls(session.access_token, (tx) =>
      tx.select({ id: users.id }).from(users).where(inArray(users.id, [userA, userB])),
    );
    expect(rows.map((r) => r.id)).toEqual([userA]);
  });

  it("is bypassed by adminDb, proving withRls is what applies RLS", async () => {
    const rows = await adminDb.select({ id: users.id }).from(users).where(inArray(users.id, [userA, userB]));
    expect(rows).toHaveLength(2);
  });

  it("cannot be updated by a signed-in user", async () => {
    const { client } = await signedInClient(emailA, password);
    await client.from("users").update({ email_verified: true, password_set: true }).eq("id", userA);
    const [row] = await adminDb.select().from(users).where(eq(users.id, userA));
    expect(row.emailVerified).toBe(false);
    expect(row.passwordSet).toBe(false);
  });
});

describe("public.auth_rate_limits", () => {
  it("is invisible and read-only to signed-in users", async () => {
    await adminDb.insert(authRateLimits).values({ key: "rls-probe", windowStart: new Date(), count: 1 });
    const { client } = await signedInClient(emailA, password);

    const read = await client.from("auth_rate_limits").select("*");
    expect(read.data ?? []).toHaveLength(0);

    const write = await client.from("auth_rate_limits").insert({ key: "rls-write", window_start: new Date().toISOString(), count: 0 });
    expect(write.error).not.toBeNull();
  });
});
