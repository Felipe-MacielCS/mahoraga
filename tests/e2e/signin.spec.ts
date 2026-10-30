import { expect, test } from "@playwright/test";
import { uniqueEmail } from "../helpers/supabase";
import { fillSignIn, formAlert, testUser } from "./fixtures";

const GENERIC = "Email or password is incorrect.";

test.describe("US1 sign in", () => {
  test("US1-4: a returning user lands on the dashboard", async ({ page }) => {
    const started = Date.now();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
    await fillSignIn(page, testUser.email, testUser.password);
    await expect(page).toHaveURL("/dashboard");
    expect(Date.now() - started).toBeLessThan(15_000); // SC-002
  });

  test("US1-5: wrong password and unknown email get the same generic error", async ({ page }) => {
    await page.goto("/");
    await fillSignIn(page, testUser.email, "definitely-wrong-password");
    const wrongPassword = formAlert(page);
    await expect(wrongPassword).toHaveText(GENERIC);
    const wrongPasswordHtml = await wrongPassword.evaluate((el) => el.outerHTML);

    await fillSignIn(page, uniqueEmail("nobody"), "definitely-wrong-password");
    const unknownEmail = formAlert(page);
    await expect(unknownEmail).toHaveText(GENERIC);
    expect(await unknownEmail.evaluate((el) => el.outerHTML)).toBe(wrongPasswordHtml);
    await expect(page).not.toHaveURL("/dashboard");
  });

  test("FR-009: Google and email/password are the only sign-in methods", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await expect(page.getByRole("button", { name: /continue with (?!google)/i })).toHaveCount(0);
  });
});
