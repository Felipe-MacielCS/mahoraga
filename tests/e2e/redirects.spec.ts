import { expect, test } from "@playwright/test";
import { fillSignIn, signInAsTestUser, testUser } from "./fixtures";

const PROTECTED_TEXT = /Dashboard|Set up your profile/;

test.describe("US3 access control", () => {
  for (const path of ["/dashboard", "/setup", "/does-not-exist"]) {
    test(`US3-1: a signed-out visit to ${path} ends on the landing page with no protected content`, async ({ page, request }) => {
      const raw = await request.get(path, { maxRedirects: 0 });
      expect(raw.status()).toBe(307);
      expect(raw.headers().location).toMatch(/\/$/);
      expect(await raw.text()).not.toMatch(PROTECTED_TEXT);

      await page.goto(path);
      await expect(page).toHaveURL("/");
      await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
    });
  }

  test("US3-2: a signed-in user sees protected pages", async ({ page }) => {
    await signInAsTestUser(page);
    // The test account has finished profile setup, so /setup itself now goes
    // to the dashboard (feature 002, FR-012b); a setup step still renders.
    await page.goto("/setup/contact");
    await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
  });

  test("US3-3: a signed-in user who opens the landing page goes to the dashboard", async ({ page }) => {
    await signInAsTestUser(page);
    await page.goto("/");
    await expect(page).toHaveURL("/dashboard");
  });

  test("deep link while signed out: after sign-in the user lands per the first-time rule, not the requested page", async ({ page }) => {
    await page.goto("/setup");
    await expect(page).toHaveURL("/");
    await fillSignIn(page, testUser.email, testUser.password);
    await expect(page).toHaveURL("/dashboard");
  });

  test("a forged session cookie is rejected by the signed-in layout", async ({ page, context }) => {
    const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321").hostname.split(".")[0];
    await context.addCookies([
      { name: `sb-${ref}-auth-token`, value: "base64-eyJmb3JnZWQiOnRydWV9", url: "http://localhost:3000" },
    ]);
    await page.goto("/dashboard");
    await expect(page).toHaveURL("/");
    await expect(page.getByText("Dashboard", { exact: true })).toHaveCount(0);
  });
});
