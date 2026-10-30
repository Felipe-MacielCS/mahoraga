import { expect, type Page } from "@playwright/test";

export const testUser = {
  email: process.env.E2E_TEST_EMAIL ?? "",
  password: process.env.E2E_TEST_PASSWORD ?? "",
};

/** The form's own error message (Next.js also renders a route announcer with role="alert"). */
export function formAlert(page: Page) {
  return page.locator("form").getByRole("alert");
}

export async function fillSignIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Signs in as the dedicated returning test account and waits for the dashboard. */
export async function signInAsTestUser(page: Page) {
  await page.goto("/");
  await fillSignIn(page, testUser.email, testUser.password);
  await expect(page).toHaveURL("/dashboard");
}
