import { expect, test } from "@playwright/test";
import { adminClient } from "../helpers/supabase";
import { card, clearFakeOverride, deleteCreatedUsers, findJobs, openJob, resetJobCache, shown, signInWithProfile } from "./jobs-fixtures";

// User Story 3 (spec.md, FR-023 to FR-026, SC-004): one click from a found
// job to a tailored resume, with the job's company and title suggested and
// the job remembered. Uses feature 003's pipeline and the fake AI.

test.beforeEach(async () => {
  clearFakeOverride();
  await resetJobCache();
});

test.afterAll(deleteCreatedUsers);

test("US3-1/2/3: Tailor resume from the list lands on the resume, suggests the job, and saving keeps the job", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "jtailor-1");
  await findJobs(page);
  // A search alone generates nothing.
  const before = await adminClient().from("generation_events").select("id").eq("user_id", userId);
  expect(before.data).toHaveLength(0);

  await card(page, "Software Engineering Intern").getByRole("button", { name: /Tailor resume/ }).click();
  await expect(page).toHaveURL("/resumes/new", { timeout: 45_000 });
  await expect(page.getByRole("region", { name: "Resume preview" })).toBeVisible({ timeout: 30_000 });
  await expect(shown(page.getByText("Made for: Software Engineering Intern at Example Robotics"))).toBeVisible();
  await expect(shown(page.getByRole("link", { name: /View original posting/ }))).toHaveAttribute("rel", "noopener");

  await page.getByRole("button", { name: "Save resume" }).click();
  await expect(page.getByLabel("Company")).toHaveValue("Example Robotics");
  await expect(page.getByLabel("Job title")).toHaveValue("Software Engineering Intern");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/);
  await expect(shown(page.getByText("Made for: Software Engineering Intern at Example Robotics"))).toBeVisible();
  await expect(shown(page.getByRole("link", { name: /View original posting/ }))).toHaveAttribute(
    "href",
    "https://job-boards.greenhouse.io/examplerobotics/jobs/5001",
  );
});

test("US3-4: Tailor resume from the description page works too", async ({ page }) => {
  await signInWithProfile(page, "jtailor-4");
  await findJobs(page);
  await openJob(page, "Backend Developer Intern");
  await page.getByRole("button", { name: /Tailor resume/ }).click();
  await expect(page).toHaveURL("/resumes/new", { timeout: 45_000 });
  await expect(shown(page.getByText("Made for: Backend Developer Intern at Example Health Labs"))).toBeVisible();
});

test("FR-025: a posting under 200 characters can't be tailored, and its description page still works", async ({ page }) => {
  await signInWithProfile(page, "jtailor-short");
  await findJobs(page);
  const short = card(page, "IT Support Intern");
  await short.getByRole("button", { name: /Tailor resume/ }).click();
  await expect(short.getByText(/too short to tailor a resume from/)).toBeVisible();
  await expect(page).toHaveURL("/jobs");
  await openJob(page, "IT Support Intern");
  await expect(shown(page.getByTestId("job-description"))).toContainText("Help users with Python and SQL scripts.");
});

test("SC-004: at the daily generation limit, the reset time is shown and nothing is generated", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "jtailor-limit");
  await findJobs(page);
  const events = Array.from({ length: 20 }, () => ({
    user_id: userId,
    outcome: "success",
    counts_toward_limit: true,
    prompt_version: "test",
    model: "fake-model",
  }));
  const { error } = await adminClient().from("generation_events").insert(events);
  if (error) throw new Error(error.message);
  const target = card(page, "Frontend Engineer");
  await target.getByRole("button", { name: /Tailor resume/ }).click();
  await expect(target.getByText(/You've used all 20 resume generations for today\. You can generate again /)).toBeVisible();
  const resumes = await adminClient().from("tailored_resumes").select("id").eq("user_id", userId);
  expect(resumes.data).toHaveLength(0);
});
