import { expect, type Page, test } from "@playwright/test";
import { cardTitles, reachStep } from "./profile-fixtures";

// User Story 4: education (spec.md US4-1 to US4-5, FR-015, FR-018, FR-018a).

const form = (page: Page, name = "New education") => page.getByRole("form", { name });
const nextYear = new Date().getFullYear() + 1;

async function addSchool(page: Page, school: { name: string; credential?: string; start?: string; end?: string; gpa?: string; scale?: string }) {
  const f = form(page);
  await f.getByLabel("School", { exact: true }).fill(school.name);
  await f.getByLabel("Degree or credential", { exact: true }).fill(school.credential ?? "B.S.");
  if (school.start) await f.getByLabel("Start month", { exact: true }).fill(school.start);
  if (school.end) await f.getByLabel("Graduation month", { exact: true }).fill(school.end);
  if (school.gpa) await f.getByLabel("GPA", { exact: true }).fill(school.gpa);
  if (school.scale !== undefined) await f.getByLabel("GPA scale", { exact: true }).selectOption({ value: school.scale });
  await f.getByRole("button", { name: "Save", exact: true }).click();
}

test.describe("US4 education", () => {
  test("US4-1/US4-2: a school is listed, and a future graduation shows Expected", async ({ page }) => {
    await reachStep(page, "edu-1", "education");
    await addSchool(page, { name: "Example University", credential: "B.S.", start: "2023-09", end: `${nextYear}-05`, gpa: "3.8", scale: "4.0" });
    await expect(page.getByRole("heading", { name: "Example University", level: 3 })).toBeVisible();
    await expect(page.getByText(`B.S. · Expected May ${nextYear} · GPA 3.80/4.0`)).toBeVisible();
  });

  test("US4-3: in-progress schools come first", async ({ page }) => {
    await reachStep(page, "edu-3", "education");
    await addSchool(page, { name: "Old College", start: "2015-09", end: "2019-05" });
    await expect(page.getByRole("heading", { name: "Old College", level: 3 })).toBeVisible();
    await addSchool(page, { name: "Current University", start: "2024-09", end: `${nextYear}-05` });
    await expect(page.getByRole("heading", { name: "Current University", level: 3 })).toBeVisible();
    expect(await cardTitles(page)).toEqual(["Current University", "Old College"]);
  });

  test("US4-4: a GPA over its scale names the field", async ({ page }) => {
    await reachStep(page, "edu-4", "education");
    await addSchool(page, { name: "Example University", gpa: "4.5", scale: "4.0" });
    await expect(form(page).getByLabel("GPA", { exact: true })).toHaveAccessibleDescription(/Enter a GPA from 0 up to the scale/);
    await addSchool(page, { name: "Example University", gpa: "3.5", scale: "" });
    await expect(form(page).getByLabel("GPA scale", { exact: true })).toHaveAccessibleDescription("Choose the GPA scale.");
  });

  test("US4-5: editing keeps the ID; deleting a school with courses warns", async ({ page }) => {
    await reachStep(page, "edu-5", "education");
    await addSchool(page, { name: "Example University" });
    await expect(page.getByRole("heading", { name: "Example University", level: 3 })).toBeVisible();

    await page.goto("/profile");
    await page.getByRole("link", { name: "Edit Example University" }).click();
    await expect(page).toHaveURL(/\/profile\/education\/[0-9a-f-]{36}$/);
    const url = page.url();
    await page.getByLabel("Honors", { exact: true }).fill("Dean's List");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    expect(page.url()).toBe(url);

    // Two courses under the school.
    for (const title of ["Intro to Programming", "Calculus I"]) {
      await page.goto("/profile/course/new");
      await page.getByLabel("Course title", { exact: true }).fill(title);
      await page.getByLabel("Term", { exact: true }).fill("Fall 2025");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page).toHaveURL(/\/profile\/course\/[0-9a-f-]{36}$/);
    }

    await page.goto("/profile");
    await page.getByRole("button", { name: "Delete Example University" }).click();
    const confirm = page.getByRole("group", { name: "Confirm deleting Example University" });
    await expect(confirm.getByText("Its 2 courses will also be deleted.")).toBeVisible();
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Example University", level: 3 })).toHaveCount(0);
    await expect(page.getByText("Intro to Programming")).toHaveCount(0);
  });
});
