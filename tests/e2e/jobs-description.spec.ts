import { expect, test } from "@playwright/test";
import { card, clearFakeOverride, deleteCreatedUsers, findJobs, openJob, resetJobCache, shown, signInWithProfile } from "./jobs-fixtures";

// User Story 2 (spec.md, FR-020, FR-021): a found job's details, why it fits,
// gaps, the full posting as text, and the link to the original.

test.beforeEach(async () => {
  clearFakeOverride();
  await resetJobCache();
});

test.afterAll(deleteCreatedUsers);

test("US2-1/2/3: details, Why it fits from the profile, gaps, the description as text and the original posting", async ({ page }) => {
  await signInWithProfile(page, "jdesc-1");
  await findJobs(page);
  await openJob(page, "Software Engineering Intern");
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);

  await expect(shown(page.getByText("Example Robotics · Remote", { exact: true }))).toBeVisible();
  await expect(shown(page.getByText("Posted 1 day ago", { exact: true }))).toBeVisible();
  await expect(page.getByRole("meter")).toBeVisible();

  const fit = page.getByRole("list", { name: "From your profile" });
  await expect(fit).toHaveText(/TypeScript/);
  // Only names that exist in the seeded student profile.
  for (const item of await fit.getByRole("listitem").allTextContents()) {
    expect(item).toMatch(/^(Skill|Experience|Project|Education): (TypeScript|Python|JavaScript|SQL|React|Node\.js|PostgreSQL|Git)$/);
  }
  await expect(page.getByRole("heading", { name: "Not found in your profile" })).toBeVisible();
  await expect(page.getByText("Experience with Kubernetes")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mahoraga's reading of this posting" })).toBeVisible();

  const description = page.getByTestId("job-description");
  await expect(description).toContainText("Build robot dashboards in TypeScript and React");
  await expect(description).toContainText("- Computer Science students welcome");
  await expect(description).not.toContainText("alert");
  await expect(description.locator("script")).toHaveCount(0);

  const original = page.getByRole("link", { name: /View original posting/ });
  await expect(original).toHaveAttribute("href", "https://job-boards.greenhouse.io/examplerobotics/jobs/5001");
  await expect(original).toHaveAttribute("target", "_blank");
  await expect(original).toHaveAttribute("rel", "noopener");
  await expect(shown(page.getByText("on Greenhouse", { exact: true }))).toBeVisible();
});

test("US2-4: Back to matching jobs returns to the same card", async ({ page }) => {
  await signInWithProfile(page, "jdesc-4");
  await findJobs(page);
  const target = card(page, "Part-time Web Developer");
  const id = await target.getAttribute("id");
  await openJob(page, "Part-time Web Developer");
  await page.getByRole("link", { name: "Back to matching jobs" }).click();
  await expect(page).toHaveURL(`/jobs#${id}`);
  await expect(shown(page.locator(`#${id}`))).toBeInViewport();
});

test("FR-022: an unknown job and a job from a replaced search are not found", async ({ page }) => {
  await signInWithProfile(page, "jdesc-404");
  await findJobs(page);
  const href = await card(page, "Frontend Engineer").getByRole("link", { name: /Read job description/ }).getAttribute("href");
  await page.goto("/jobs/00000000-0000-4000-8000-000000000000");
  await expect(shown(page.getByText("This page could not be found."))).toBeVisible();

  await page.goto("/jobs");
  await findJobs(page);
  await page.goto(href ?? "/jobs/x");
  await expect(shown(page.getByText("This page could not be found."))).toBeVisible();
});
