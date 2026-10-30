import { afterAll, beforeAll, expect, it } from "vitest";
import { anonClient, createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// research.md §R4: getUser() (used by the signed-in layout) must reject a
// session ended elsewhere even though its access token hasn't expired yet. If
// this ever fails, lower [auth] jwt_expiry instead (see research.md).

const password = "revoked-session-pw";
let email: string;
let id: string;

beforeAll(async () => {
  email = uniqueEmail("revoked");
  id = await createPasswordUser(email, password);
});

afterAll(async () => {
  await deleteUser(id);
});

it("FR-025: a session ended elsewhere is rejected on its next check", async () => {
  const a = await signedInClient(email, password);
  const b = await signedInClient(email, password);

  const { error } = await a.client.auth.signOut({ scope: "others" });
  expect(error).toBeNull();

  const check = await anonClient().auth.getUser(b.session.access_token);
  expect(check.error, "getUser accepted a revoked session; lower jwt_expiry (research.md §R4)").not.toBeNull();
  expect((await anonClient().auth.getUser(a.session.access_token)).error).toBeNull();
});
