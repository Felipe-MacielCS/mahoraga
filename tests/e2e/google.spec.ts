import { expect, test } from "@playwright/test";

// The live Google consent screen is checked manually (quickstart.md §5). These
// cover the parts of the flow that don't need a real Google account.

test("US2-3: cancelling at Google returns signed out to the landing page with a message", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&error_description=User+cancelled");
  await expect(page).toHaveURL("/?notice=google_cancelled");
  await expect(page.getByRole("status").filter({ hasText: "Sign-in was cancelled." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
});

test("Google unavailable: a bad callback says so and email sign-in still works", async ({ page }) => {
  await page.goto("/auth/callback?code=not-a-real-code");
  await expect(page).toHaveURL("/?notice=google_unavailable");
  await expect(
    page.getByRole("status").filter({ hasText: "Google sign-in is unavailable right now. Email sign-in still works." }),
  ).toBeVisible();
});

test("Continue with Google hands off to Supabase's Google authorize endpoint", async ({ page }) => {
  await page.goto("/");
  const request = page.waitForRequest((req) => req.url().includes("/auth/v1/authorize") && req.url().includes("provider=google"));
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const authorize = new URL((await request).url());
  expect(authorize.searchParams.get("redirect_to")).toBe("http://localhost:3000/auth/callback");
  expect(authorize.searchParams.get("code_challenge")).toBeTruthy(); // PKCE
});
