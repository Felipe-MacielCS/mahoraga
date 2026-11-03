import { expect, type Page, test } from "@playwright/test";
import { reachStep } from "./profile-fixtures";

// User Story 7: transcript (spec.md US7-1 to US7-7, FR-015, FR-019b to FR-019f).
// The PDFs are the fake fixtures in tests/fixtures/transcripts.

const FIXTURES = "tests/fixtures/transcripts";

/** A new account with one school, on the transcript step. */
async function transcriptStep(page: Page, tag: string) {
  await reachStep(page, tag, "education");
  const school = page.getByRole("form", { name: "New education" });
  await school.getByLabel("School", { exact: true }).fill("Example University");
  await school.getByLabel("Degree or credential", { exact: true }).fill("B.S.");
  await school.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Example University", level: 3 })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL("/setup/projects");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page).toHaveURL("/setup/skills");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page).toHaveURL("/setup/transcript");
}

const schoolSection = (page: Page) => page.getByRole("region", { name: "Example University" });
const courseTitles = (page: Page) => schoolSection(page).locator("ul > li > h4").allTextContents();
const upload = (page: Page) => page.getByLabel("Upload a transcript PDF for Example University");

test.describe("US7 transcript", () => {
  test("US7-2: without a school, the step says to add one first", async ({ page }) => {
    await reachStep(page, "tr-2", "transcript");
    await expect(page.getByText("Add a school first.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
  });

  test("US7-1/US7-4: a course added by hand is listed; no grade shows In progress", async ({ page }) => {
    await transcriptStep(page, "tr-1");
    const form = page.getByRole("form", { name: "New course" });
    await form.getByLabel("Course code", { exact: true }).fill("CS 1010");
    await form.getByLabel("Course title", { exact: true }).fill("Intro to Programming");
    await form.getByLabel("Term", { exact: true }).fill("Fall 2025");
    await form.getByLabel("Credits", { exact: true }).fill("3");
    await form.getByRole("button", { name: "Save", exact: true }).click();
    await expect(schoolSection(page).getByRole("heading", { name: "CS 1010 Intro to Programming" })).toBeVisible();
    await expect(schoolSection(page).getByText("Fall 2025 · In progress · 3 credits")).toBeVisible();
  });

  test("US7-3/US7-5: upload, review, correct, untick, and add exactly the ticked rows", async ({ page }) => {
    await transcriptStep(page, "tr-3");
    // Hold the response briefly so the reading state is visible.
    await page.route("**/api/profile/transcript", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });
    await upload(page).setInputFiles(`${FIXTURES}/columns.pdf`);
    await expect(page.getByText("Reading your transcript…")).toBeVisible();

    const review = page.getByRole("region", { name: "Review courses from Example University" });
    await expect(review).toBeVisible();
    await expect(review.getByRole("listitem")).toHaveCount(20);
    // The "92" row is highlighted with a note (spec edge case).
    await expect(review.getByRole("listitem", { name: "Row 14" }).getByText(/grade wasn't one we accept/)).toBeVisible();
    // Nothing is saved yet.
    expect(await courseTitles(page)).toEqual([]);

    await review.getByLabel("Title, row 1", { exact: true }).fill("Intro to Programming (Honors)");
    await review.getByLabel("Include row 2", { exact: true }).uncheck();
    await review.getByRole("button", { name: "Add 19 courses" }).click();
    await expect(page.getByText("Added 19 courses.")).toBeVisible();

    await page.reload();
    await expect.poll(async () => (await courseTitles(page)).length).toBe(19);
    const titles = await courseTitles(page);
    expect(titles).toContain("CS 1010 Intro to Programming (Honors)");
    expect(titles).not.toContain("CS 1020 Programming Lab");
  });

  test("US7-5: Cancel adds nothing", async ({ page }) => {
    await transcriptStep(page, "tr-cancel");
    await upload(page).setInputFiles(`${FIXTURES}/terms.pdf`);
    const review = page.getByRole("region", { name: "Review courses from Example University" });
    await expect(review).toBeVisible();
    await review.getByRole("button", { name: "Cancel" }).click();
    await expect(review).toHaveCount(0);
    await page.reload();
    await expect(schoolSection(page).getByText("No courses yet")).toBeVisible();
  });

  test("US7-6: a file that isn't a PDF says so and offers manual entry", async ({ page }) => {
    await transcriptStep(page, "tr-6");
    await upload(page).setInputFiles(`${FIXTURES}/not-a-pdf.txt`);
    await expect(page.getByText("That file is not a PDF. You can add courses by hand below.")).toBeVisible();
  });

  test("US7-7: deleting the school warns about its courses", async ({ page }) => {
    await transcriptStep(page, "tr-7");
    await upload(page).setInputFiles(`${FIXTURES}/terms.pdf`);
    await page.getByRole("button", { name: /^Add \d+ courses$/ }).click();
    await expect(page.getByText(/^Added \d+ courses\.$/)).toBeVisible();

    await page.goto("/profile");
    await page.getByRole("button", { name: "Delete Example University" }).click();
    await expect(page.getByText("Its 21 courses will also be deleted.")).toBeVisible();
  });
});
