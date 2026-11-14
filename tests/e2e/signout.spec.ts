import { expect, test } from "@playwright/test";
import { signInAsTestUser } from "./fixtures";

test.describe("US4 sign out", () => {
  test("FR-023: every signed-in page has a sign-out control", async ({ page }) => {
    await signInAsTestUser(page);
    for (const path of ["/dashboard", "/setup"]) {
      await page.goto(path);
      await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    }
  });

  test("US4-2 and US4-3: signing out from any page lands on the landing page, and back shows nothing protected", async ({ page }) => {
    await signInAsTestUser(page);
    await page.goto("/setup");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Set up your profile" })).toHaveCount(0);

    await page.goto("/setup");
    await expect(page).toHaveURL("/");
  });

  test("US4-4: after signing out in one tab, the other tab is signed out on its next load", async ({ context }) => {
    const tabA = await context.newPage();
    await signInAsTestUser(tabA);
    const tabB = await context.newPage();
    await tabB.goto("/dashboard");
    await expect(tabB.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    await tabA.getByRole("button", { name: "Sign out" }).click();
    await expect(tabA).toHaveURL("/");

    await tabB.reload();
    await expect(tabB).toHaveURL("/");
  });
});
