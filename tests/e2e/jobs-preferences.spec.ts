import { expect, test } from "@playwright/test";
import { card, clearFakeOverride, deleteCreatedUsers, findJobs, jobCards, resetJobCache, signInWithProfile } from "./jobs-fixtures";

// User Story 4 (spec.md, FR-027, FR-028): saved location, remote and
// role-kind preferences shape every search.

test.beforeEach(async () => {
  clearFakeOverride();
  await resetJobCache();
});

test.afterAll(deleteCreatedUsers);

test("US4-1: Remote only lists only remote jobs", async ({ page }) => {
  await signInWithProfile(page, "jpref-1");
  await page.goto("/jobs");
  await page.getByLabel("Remote only").check();
  await findJobs(page);
  await expect(jobCards(page).first()).toBeVisible();
  await expect(card(page, "Data Analyst Intern")).toHaveCount(0);
  for (const text of await jobCards(page).allTextContents()) expect(text).toContain("Remote");
});

test("US4-2: a location lists jobs there plus remote ones, and only jobs there without remote", async ({ page }) => {
  await signInWithProfile(page, "jpref-2");
  await page.goto("/jobs");
  await page.getByLabel("Location").fill("Example City");
  await findJobs(page);
  await expect(card(page, "Data Analyst Intern")).toHaveCount(1);
  await expect(card(page, "Frontend Engineer")).toHaveCount(1);

  await page.getByLabel("Include remote jobs").uncheck();
  await findJobs(page);
  await expect(jobCards(page)).toHaveCount(1);
  await expect(card(page, "Data Analyst Intern")).toHaveCount(1);
});

test("US4-3/4: Internship lists only internships, and preferences are still set after reload", async ({ page }) => {
  await signInWithProfile(page, "jpref-3");
  await page.goto("/jobs");
  const internship = page.getByRole("button", { name: "Internship" });
  await internship.click();
  await expect(internship).toHaveAttribute("aria-pressed", "true");
  await findJobs(page);
  await expect(jobCards(page).first()).toBeVisible();
  for (const text of await jobCards(page).allTextContents()) expect(text).toContain("Internship");
  await expect(card(page, "Part-time Web Developer")).toHaveCount(0);
  await expect(card(page, "Frontend Engineer")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("button", { name: "Internship" })).toHaveAttribute("aria-pressed", "true");
});

test("Save preferences saves without searching, and a 1-character location is refused", async ({ page }) => {
  await signInWithProfile(page, "jpref-save");
  await page.goto("/jobs");
  await page.getByLabel("Location").fill("X");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Location needs 2 to 100 characters, or leave it empty.")).toBeVisible();

  await page.getByLabel("Location").fill("Example Town");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Preferences saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Location")).toHaveValue("Example Town");
  await expect(page.getByText("No search yet.", { exact: false })).toBeVisible();
  await expect(page.getByText("5 searches left today")).toBeVisible();
});
