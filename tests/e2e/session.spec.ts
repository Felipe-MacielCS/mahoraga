import { expect, test } from "@playwright/test";
import { signInAsTestUser } from "./fixtures";

test("US4-1 / SC-005: a session survives closing and reopening the browser", async ({ browser }) => {
  const first = await browser.newContext();
  const page = await first.newPage();
  await signInAsTestUser(page);

  const authCookies = (await first.cookies()).filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  expect(authCookies.length).toBeGreaterThan(0);
  const sevenDays = Date.now() / 1000 + 7 * 24 * 60 * 60;
  for (const cookie of authCookies) expect(cookie.expires).toBeGreaterThan(sevenDays);

  const saved = await first.storageState();
  await first.close();

  const reopened = await browser.newContext({ storageState: saved });
  const again = await reopened.newPage();
  await again.goto("/dashboard");
  await expect(again).toHaveURL("/dashboard");
  await expect(again.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await reopened.close();
});
