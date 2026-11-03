import { expect, type Page, test } from "@playwright/test";
import { cardTitles, reachStep } from "./profile-fixtures";

// User Story 3: work experience (spec.md US3-1 to US3-6, FR-017, FR-020, FR-025).

const form = (page: Page, name = "New experience") => page.getByRole("form", { name });

async function addExperience(
  page: Page,
  entry: { title: string; organization?: string; start: string; end?: string; current?: boolean; bullet?: string },
) {
  const f = form(page);
  await f.getByLabel("Title", { exact: true }).fill(entry.title);
  await f.getByLabel("Organization", { exact: true }).fill(entry.organization ?? "Example Org");
  if (entry.current) await f.getByLabel("I currently work here").check();
  await f.getByLabel("Start month", { exact: true }).fill(entry.start);
  if (entry.end) await f.getByLabel("End month", { exact: true }).fill(entry.end);
  await f.getByLabel("Accomplishment 1", { exact: true }).fill(entry.bullet ?? "Built a thing");
  await f.getByRole("button", { name: "Save", exact: true }).click();
}

test.describe("US3 experience", () => {
  test("US3-1: an entry added during setup is listed", async ({ page }) => {
    await reachStep(page, "exp-1", "experience");
    await addExperience(page, { title: "Software Intern", start: "2024-03", end: "2024-08", bullet: "Shipped the login page" });
    await expect(page.getByRole("heading", { name: "Software Intern", level: 3 })).toBeVisible();
    await expect(page.getByText("Shipped the login page")).toBeVisible();
    await expect(page.getByText("Added. You can add another.")).toBeVisible();
    // The form is clear for the next entry.
    await expect(form(page).getByLabel("Title", { exact: true })).toHaveValue("");
  });

  test("US3-2: a current role has no end month and shows Present", async ({ page }) => {
    await reachStep(page, "exp-2", "experience");
    await form(page).getByLabel("I currently work here").check();
    await expect(form(page).getByLabel("End month", { exact: true })).toHaveCount(0);
    await addExperience(page, { title: "Tutor", start: "2025-01", current: false });
    await expect(page.getByText(/Jan 2025 – Present/)).toBeVisible();
  });

  test("US3-3: an end month before the start names the field", async ({ page }) => {
    await reachStep(page, "exp-3", "experience");
    await addExperience(page, { title: "Intern", start: "2024-06", end: "2024-01" });
    await expect(form(page).getByLabel("End month", { exact: true })).toHaveAccessibleDescription(
      "End month can't be before the start month.",
    );
    await expect(page.getByRole("heading", { name: "Intern", level: 3 })).toHaveCount(0);
  });

  test("US3-4: entries are listed current first", async ({ page }) => {
    await reachStep(page, "exp-4", "experience");
    await addExperience(page, { title: "Old Job", start: "2020-01", end: "2020-06" });
    await expect(page.getByRole("heading", { name: "Old Job", level: 3 })).toBeVisible();
    await addExperience(page, { title: "Current Job", start: "2023-01", current: true });
    await expect(page.getByRole("heading", { name: "Current Job", level: 3 })).toBeVisible();
    expect(await cardTitles(page)).toEqual(["Current Job", "Old Job"]);
  });

  test("US3-5/US3-6: edit keeps the ID; delete asks first", async ({ page }) => {
    await reachStep(page, "exp-5", "experience");
    await addExperience(page, { title: "Barista", start: "2022-01", end: "2022-12" });
    await expect(page.getByRole("heading", { name: "Barista", level: 3 })).toBeVisible();

    await page.goto("/profile");
    await page.getByRole("link", { name: "Edit Barista" }).click();
    await expect(page).toHaveURL(/\/profile\/experience\/[0-9a-f-]{36}$/);
    const url = page.url();
    const edit = form(page, "Edit experience");
    await edit.getByLabel("Title", { exact: true }).fill("Head Barista");
    await edit.getByRole("button", { name: "Save", exact: true }).click();
    await expect(edit.getByText("Saved.")).toBeVisible();
    expect(page.url()).toBe(url);

    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Head Barista", level: 3 })).toBeVisible();
    await page.getByRole("button", { name: "Delete Head Barista" }).click();
    const confirm = page.getByRole("group", { name: "Confirm deleting Head Barista" });
    await expect(confirm.getByText("Delete Head Barista? This can't be undone.")).toBeVisible();
    await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { name: "Head Barista", level: 3 })).toBeVisible();

    await page.getByRole("button", { name: "Delete Head Barista" }).click();
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Head Barista", level: 3 })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Head Barista", level: 3 })).toHaveCount(0);
  });

  test("a new entry from the profile page moves to its own URL", async ({ page }) => {
    await reachStep(page, "exp-new", "experience");
    await page.goto("/profile/experience/new");
    await page.getByLabel("Title", { exact: true }).fill("Volunteer");
    await page.getByLabel("Organization", { exact: true }).fill("Food Bank");
    await page.getByLabel("I currently work here").check();
    await page.getByLabel("Start month", { exact: true }).fill("2021-05");
    await page.getByLabel("Accomplishment 1", { exact: true }).fill("Sorted donations");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/\/profile\/experience\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: "Edit experience" })).toBeVisible();
  });

  test("an unknown entry ID is not found (FR-025)", async ({ page }) => {
    await reachStep(page, "exp-404", "experience");
    await page.goto("/profile/experience/00000000-0000-4000-8000-000000000000");
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  });
});
