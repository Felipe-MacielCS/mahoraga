import { expect, test } from "@playwright/test";
import {
  card,
  clearFakeOverride,
  deleteCreatedUsers,
  findJobs,
  jobCards,
  overrideFakeSources,
  resetJobCache,
  setPreferences,
  signInWithProfile,
} from "./jobs-fixtures";

// User Story 1 (spec.md): Find jobs gathers postings, the AI keeps or rejects
// them, and a ranked list appears. Fake sources and the fake AI only.

test.beforeEach(async () => {
  clearFakeOverride();
  await resetJobCache();
});

test.afterEach(() => clearFakeOverride());
test.afterAll(deleteCreatedUsers);

test("US1-1/2/3: the wheel, then ranked cards with details, a match meter and both buttons", async ({ page }) => {
  // One extra posting makes the fake AI take 3 seconds, so the loader can be seen.
  overrideFakeSources({ feeds: { remoteok: "e2e/remoteok-slow.json" } });
  await signInWithProfile(page, "jsearch-1");
  await page.getByRole("link", { name: "Find matching jobs" }).click();
  await expect(page).toHaveURL("/jobs");
  await expect(page.getByRole("heading", { level: 1, name: "Matching jobs" })).toBeVisible();
  await page.getByRole("button", { name: "Find jobs" }).click();
  await expect(page.getByText(/Adapting to your profile/)).toBeVisible();
  await expect(page.getByText(/Adapting to your profile/)).toBeHidden({ timeout: 45_000 });

  const intern = card(page, "Software Engineering Intern");
  await expect(intern).toHaveCount(1);
  await expect(intern).toContainText("Example Robotics · Posted 1 day ago");
  await expect(intern).toContainText("Remote · Internship · on Greenhouse");
  await expect(intern.getByRole("meter")).toHaveAttribute("aria-label", /Match: \d+%, Strong match/);
  await expect(intern.getByRole("link", { name: /Read job description/ })).toBeVisible();
  await expect(intern.getByRole("button", { name: /Tailor resume/ })).toBeVisible();
  // FAKE_FIT: 8 makes it the best match.
  await expect(jobCards(page).first()).toContainText("Software Engineering Intern");

  const levels = await jobCards(page).getByRole("meter").evaluateAll((meters) => meters.map((m) => Number(m.getAttribute("aria-valuenow"))));
  expect(levels).toEqual([...levels].sort((a, b) => b - a));
});

test("US1-4/5/6: unrelated, rejected and duplicate postings are not listed twice or at all", async ({ page }) => {
  await signInWithProfile(page, "jsearch-4");
  await findJobs(page);
  await expect(jobCards(page)).toHaveCount(7);
  for (const absent of ["Registered Nurse", "Long Haul Truck Driver", "Pflegefachkraft (Nurse)", "Junior Full Stack Developer", "QA Tester (Python)"]) {
    await expect(card(page, absent)).toHaveCount(0);
  }
  await expect(card(page, "Software Engineering Intern")).toHaveCount(1);
});

test("US1-7: reloading shows the same list and the last search time without searching again", async ({ page }) => {
  await signInWithProfile(page, "jsearch-7");
  await findJobs(page);
  const titles = await jobCards(page).getByRole("heading").allTextContents();
  await expect(page.getByText("4 searches left today")).toBeVisible();
  await page.reload();
  await expect(jobCards(page)).toHaveCount(titles.length);
  expect(await jobCards(page).getByRole("heading").allTextContents()).toEqual(titles);
  await expect(page.getByText(/^Last search: /)).toBeVisible();
  await expect(page.getByText("4 searches left today")).toBeVisible();
});

test("US1-8: a profile without skills, experience or projects is asked to add them first", async ({ page }) => {
  await signInWithProfile(page, "jsearch-8", "empty");
  await page.goto("/jobs");
  await expect(page.getByText("Add to your profile first")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add skills" })).toHaveAttribute("href", "/profile#skills");
  await expect(page.getByRole("button", { name: "Find jobs" })).toHaveCount(0);
});

test("US1-9: preferences that match nothing show No matching jobs with suggestions", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "jsearch-9");
  await setPreferences(userId, { location: "Nowhere Town", include_remote: false });
  await findJobs(page);
  await expect(page.getByRole("heading", { name: "No matching jobs" })).toBeVisible();
  await expect(page.getByText("Allow remote jobs, or clear the location.")).toBeVisible();
  await expect(jobCards(page)).toHaveCount(0);
});

test("the top bar links to Jobs", async ({ page }) => {
  await signInWithProfile(page, "jsearch-nav");
  await page.getByRole("banner").getByRole("link", { name: "Jobs" }).click();
  await expect(page).toHaveURL("/jobs");
});
