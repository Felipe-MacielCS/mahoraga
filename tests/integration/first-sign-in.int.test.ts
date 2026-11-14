import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { claimFirstSignIn, markPasswordSet } from "@/db/queries/users";
import { users } from "@/db/schema";
import { createPasswordUser, deleteUser, uniqueEmail } from "../helpers/supabase";

let id: string;

beforeAll(async () => {
  id = await createPasswordUser(uniqueEmail("first"), "first-sign-in-pw");
});

afterAll(async () => {
  await deleteUser(id);
});

describe("claimFirstSignIn (FR-019, FR-020)", () => {
  it("is true exactly once, then false on every later sign-in", async () => {
    expect(await claimFirstSignIn(id)).toBe(true);
    expect(await claimFirstSignIn(id)).toBe(false);
    expect(await claimFirstSignIn(id)).toBe(false);
    const [row] = await adminDb.select().from(users).where(eq(users.id, id));
    expect(row.firstSignedInAt).toBeInstanceOf(Date);
  });
});

describe("markPasswordSet", () => {
  it("records that the account has a password", async () => {
    await markPasswordSet(id);
    const [row] = await adminDb.select().from(users).where(eq(users.id, id));
    expect(row.passwordSet).toBe(true);
  });
});
