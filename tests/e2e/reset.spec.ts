import { expect, type Page, test } from "@playwright/test";
import postgres from "postgres";
import { adminClient, createPasswordUser, deleteUser, uniqueEmail } from "../helpers/supabase";
import { countEmailsTo, latestEmailTo } from "../helpers/mailpit";
import { fillSignIn, formAlert, signInAsTestUser, testUser } from "./fixtures";

const CONFIRMATION =
  "If an account uses this email, a reset link is on its way. It can take a few minutes; you can request another if it does not arrive.";
const LINK_INVALID = "This reset link is no longer valid. Request a new one.";
const NEW_PASSWORD = "brand-new-password-1";

async function requestReset(page: Page, email: string) {
  await page.goto("/reset-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(CONFIRMATION)).toBeVisible();
}

async function setPasswordSet(email: string, value: boolean) {
  const sql = postgres(process.env.DATABASE_URL ?? "", { prepare: false, max: 1 });
  try {
    await sql`update public.users set password_set = ${value} from auth.users a where a.id = public.users.id and a.email = ${email}`;
  } finally {
    await sql.end();
  }
}

test.describe.serial("US5 password reset (dedicated account)", () => {
  let link = "";

  test.afterAll(async () => {
    // Put the dedicated account back the way the other tests expect it.
    const sql = postgres(process.env.DATABASE_URL ?? "", { prepare: false, max: 1 });
    const [user] = await sql<{ id: string }[]>`select id from auth.users where email = ${testUser.email}`;
    await sql`delete from public.auth_rate_limits where key = ${`reset:${testUser.email}`}`;
    await sql.end();
    await adminClient().auth.admin.updateUserById(user.id, { password: testUser.password });
  });

  test("US5-1: requesting a reset emails a single-use link", async ({ page }) => {
    const before = Date.now();
    await requestReset(page, testUser.email);
    const email = await latestEmailTo(testUser.email, { after: before - 1000 });
    expect(email.subject).toBe("Reset your Mahoraga password");
    expect(email.confirmLink).toMatch(/\/auth\/confirm\?token_hash=[^&]+&type=recovery$/);
    link = email.confirmLink ?? "";
  });

  test("US5-3: the link lets the user set a new password and signs them in", async ({ page }) => {
    await page.goto(link);
    await expect(page).toHaveURL("/reset-password/new");
    await page.getByLabel("New password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page).toHaveURL("/dashboard");

    await page.context().clearCookies();
    await page.goto("/");
    await fillSignIn(page, testUser.email, testUser.password);
    await expect(formAlert(page)).toHaveText("Email or password is incorrect.");
    await fillSignIn(page, testUser.email, NEW_PASSWORD);
    await expect(page).toHaveURL("/dashboard");
  });

  test("US5-4: a used link is no longer valid and offers a new request", async ({ page }) => {
    await page.goto(link);
    await expect(page).toHaveURL("/reset-password?error=link_invalid");
    await expect(page.getByText(LINK_INVALID)).toBeVisible();
    await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
  });
});

test.describe("US5 reset rules", () => {
  test("US5-2: an unknown email gets the identical confirmation and no email", async ({ page }) => {
    const nobody = uniqueEmail("nobody");
    await requestReset(page, nobody);
    await page.waitForTimeout(1500);
    expect(await countEmailsTo(nobody)).toBe(0);
  });

  test("expired or malformed link: same 'no longer valid' result", async ({ page }) => {
    await page.goto("/auth/confirm?token_hash=pkce_0000000000000000000000000000000000&type=recovery");
    await expect(page).toHaveURL("/reset-password?error=link_invalid");
    await expect(page.getByText(LINK_INVALID)).toBeVisible();
  });

  test("US5-5 / FR-017: an account without an app password gets no reset email", async ({ page }) => {
    const email = uniqueEmail("google-only");
    const id = await createPasswordUser(email, "unused-password-1");
    try {
      await setPasswordSet(email, false);
      await requestReset(page, email);
      await page.waitForTimeout(1500);
      expect(await countEmailsTo(email)).toBe(0);
    } finally {
      await deleteUser(id);
    }
  });

  test("FR-015: a 4th request within the hour sends no email but looks the same", async ({ page }) => {
    const email = uniqueEmail("reset-limit");
    const id = await createPasswordUser(email, "reset-limit-password");
    try {
      await setPasswordSet(email, true);
      for (let i = 0; i < 4; i++) {
        await requestReset(page, email);
        await page.waitForTimeout(1200); // Supabase allows one email per address per second
      }
      expect(await countEmailsTo(email)).toBe(3);
    } finally {
      await deleteUser(id);
    }
  });

  test("FR-017 / security: a normally signed-in user can't open the new-password page", async ({ page }) => {
    await signInAsTestUser(page);
    await page.goto("/reset-password/new");
    await expect(page).toHaveURL("/reset-password?error=link_invalid");
  });
});
