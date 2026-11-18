import { expect, type Page, test } from "@playwright/test";
import { adminClient } from "../helpers/supabase";
import { deleteCreatedUsers, generateAndWait, jobText, resumePdf, resumePreview, signInWithProfile } from "./resume-fixtures";

// User Story 4 (spec.md): save resumes per job, see them later, rename,
// notice when the profile changed, regenerate, and delete.

test.afterAll(deleteCreatedUsers);

// Each test generates, saves and renders PDFs several times.
test.beforeEach(() => test.slow());

async function saveAs(page: Page, company?: string, jobTitle?: string) {
  await page.getByRole("button", { name: "Save resume" }).click();
  if (company !== undefined) await page.getByLabel("Company").fill(company);
  if (jobTitle !== undefined) await page.getByLabel("Job title").fill(jobTitle);
  await page.getByRole("button", { name: "Save", exact: true }).click();
}

test("US4-1: saving asks for company and job title, pre-filled and required", async ({ page }) => {
  await signInWithProfile(page, "rsaved-1");
  await generateAndWait(page, jobText("software-intern"));
  await page.getByRole("button", { name: "Save resume" }).click();
  await expect(page.getByLabel("Company")).toHaveValue("Acme Robotics");
  await expect(page.getByLabel("Job title")).toHaveValue("Software Engineering Intern");

  await page.getByLabel("Company").fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Company is required.")).toBeVisible();
  await page.getByLabel("Company").fill("x".repeat(201));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Company can be at most 200 characters.")).toBeVisible();

  await page.getByLabel("Company").fill("Acme Robotics");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Software Engineering Intern at Acme Robotics");
});

test("US4-2 to US4-5: list, open, rename and delete saved resumes", async ({ page }) => {
  await signInWithProfile(page, "rsaved-2");
  await generateAndWait(page, jobText("with-certification", "certification"));
  await saveAs(page);
  await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/);
  await generateAndWait(page, jobText("software-intern", "clean"));
  await saveAs(page);
  // Wait for the save's redirect before navigating, or the navigation cancels it.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Software Engineering Intern at Acme Robotics");

  // US4-2: newest first, with company, title and date.
  await page.getByRole("link", { name: "Resumes", exact: true }).click();
  await expect(page).toHaveURL("/resumes");
  const items = page.getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("Software Engineering Intern");
  await expect(items.nth(0)).toContainText("Acme Robotics");
  await expect(items.nth(1)).toContainText("Example Security Partners");
  await expect(items.nth(0)).toContainText(/Created \w{3} \d{1,2}, \d{4}/);

  // US4-3: the resume, its report and its job description.
  // Each card has the title link (it opens the resume) and Download (feature 004 grid).
  await items.nth(1).getByRole("link", { name: /Security/ }).first().click();
  await expect(resumePreview(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Match report" })).toContainText("CompTIA Security+");
  // Earlier routes can stay in the DOM, hidden, so look only at what is visible.
  await page.locator("summary", { hasText: "Job description" }).filter({ visible: true }).click();
  await expect(page.locator("details").filter({ visible: true }).getByText("Junior Security Analyst", { exact: false })).toBeVisible();

  // US4-4: rename changes the names only.
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("Company").fill("Example Security");
  await page.getByLabel("Job title").fill("Security Analyst I");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Security Analyst I at Example Security");
  await expect(resumePreview(page)).toBeVisible();

  // US4-5: cancel, then confirm.
  await page.getByRole("button", { name: /^Delete / }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /^Delete / }).click();
  await page.getByRole("group", { name: /Confirm deleting/ }).getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/resumes");
  await expect(page.getByRole("listitem")).toHaveCount(1);
});

test("US4-6 and US4-7: a profile edit makes a saved resume out of date until it is regenerated", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "rsaved-3");
  await generateAndWait(page, jobText("software-intern"));
  await saveAs(page);
  await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/);
  const savedUrl = page.url();
  const id = savedUrl.split("/").pop();

  // Edit an accomplishment the resume shows.
  const { error } = await adminClient()
    .from("accomplishments")
    .update({ text: "Fixed many bugs reported by the operations team" })
    .eq("user_id", userId)
    .like("text", "Fixed 15 bugs%");
  expect(error).toBeNull();

  await page.reload();
  await expect(page.getByText("Your profile changed since this resume was made. Regenerate it to download.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download PDF" })).toHaveCount(0);
  // Out of date: shown as text, never as the PDF (FR-024a, FR-031a).
  await expect(resumePdf(page)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Resume text" })).toBeVisible();
  const refused = await page.request.get(`/api/resumes/${id}/pdf`);
  expect(refused.status()).toBe(409);

  // The list shows it too.
  await page.goto("/resumes");
  await expect(page.getByRole("listitem").first()).toContainText("Out of date");

  // US4-7: regenerate, then save: same names, download works again.
  await page.goto(savedUrl);
  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect(page.getByRole("region", { name: "Regenerated resume", exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Save and replace" }).click();
  await expect(page).toHaveURL(savedUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Software Engineering Intern at Acme Robotics");
  await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
  await expect(resumePdf(page)).toBeVisible();
  const allowed = await page.request.get(`/api/resumes/${id}/pdf`);
  expect(allowed.status()).toBe(200);
});

test("another user's saved resume looks like it doesn't exist (FR-035)", async ({ page, browser }) => {
  await signInWithProfile(page, "rsaved-4");
  await generateAndWait(page, jobText("software-intern"));
  await saveAs(page);
  await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/);
  const url = new URL(page.url()).pathname;

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signInWithProfile(other, "rsaved-5");
  await other.goto(url);
  await expect(other.getByText("This page could not be found.").or(other.getByRole("heading", { name: /not found/i }))).toBeVisible();
  await otherContext.close();
});
