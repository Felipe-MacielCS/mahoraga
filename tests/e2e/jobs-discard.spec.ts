import { expect, test } from "@playwright/test";
import { adminClient } from "../helpers/supabase";
import { card, clearFakeOverride, deleteCreatedUsers, findJobs, resetJobCache, shown, signInWithProfile } from "./jobs-fixtures";

// FR-029, FR-030: a job with a saved resume, or one the user discarded, leaves
// the list and later searches. Deleting the resume, or putting the job back
// from "Discarded jobs", lets it show up again.

test.beforeEach(async () => {
  clearFakeOverride();
  await resetJobCache();
});

test.afterAll(deleteCreatedUsers);

test("the trash button discards a job; it stays out of searches until put back", async ({ page }) => {
  await signInWithProfile(page, "jdiscard");
  await findJobs(page);
  await expect(card(page, "Data Analyst Intern")).toBeVisible();

  await card(page, "Data Analyst Intern").getByRole("button", { name: "Discard Data Analyst Intern" }).click();
  await expect(card(page, "Data Analyst Intern")).toHaveCount(0);
  await expect(shown(page.getByRole("link", { name: "Discarded jobs (1)" }))).toBeVisible();

  // A new search leaves it out.
  await findJobs(page);
  await expect(card(page, "Software Engineering Intern")).toBeVisible();
  await expect(card(page, "Data Analyst Intern")).toHaveCount(0);

  await shown(page.getByRole("link", { name: "Discarded jobs (1)" })).click();
  await expect(page.getByRole("heading", { level: 1, name: "Discarded jobs" })).toBeVisible();
  await expect(shown(page.getByRole("heading", { name: "Data Analyst Intern" }))).toBeVisible();
  await expect(shown(page.getByRole("link", { name: /View original posting/ }))).toHaveAttribute("rel", "noopener");
  await shown(page.getByRole("button", { name: /Put back in my searches/ })).click();
  await expect(shown(page.getByText("You haven't discarded any jobs."))).toBeVisible();

  // Put back: the next search can list it again.
  await page.goto("/jobs");
  await expect(card(page, "Data Analyst Intern")).toHaveCount(0);
  await findJobs(page);
  await expect(card(page, "Data Analyst Intern")).toBeVisible();
});

test("a job with a saved resume leaves the list and searches; deleting the resume brings it back", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "jsaved");
  await findJobs(page);
  await card(page, "Backend Developer Intern").getByRole("button", { name: /Tailor resume/ }).click();
  await expect(page).toHaveURL("/resumes/new", { timeout: 45_000 });
  await page.getByRole("button", { name: "Save resume" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/);

  await page.goto("/jobs");
  await expect(card(page, "Software Engineering Intern")).toBeVisible();
  await expect(card(page, "Backend Developer Intern")).toHaveCount(0);
  await findJobs(page);
  await expect(card(page, "Backend Developer Intern")).toHaveCount(0);

  const removed = await adminClient().from("tailored_resumes").delete().eq("user_id", userId).eq("status", "saved");
  expect(removed.error).toBeNull();
  // The resume is gone: the next search can list the job again.
  await page.goto("/jobs");
  await findJobs(page);
  await expect(card(page, "Backend Developer Intern")).toBeVisible();
});
