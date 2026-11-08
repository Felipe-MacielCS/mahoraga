import { expect, type Page, test } from "@playwright/test";
import { cardTitles, reachStep } from "./profile-fixtures";

// User Story 5: projects (spec.md US5-1 to US5-6, FR-019, FR-019h, FR-019i).

const form = (page: Page, name = "New project") => page.getByRole("form", { name });

async function addProject(page: Page, project: { name: string; link?: string; skills?: string[]; bullets?: string[] }) {
  const f = form(page);
  await f.getByLabel("Project name", { exact: true }).fill(project.name);
  if (project.link) await f.getByLabel("Link", { exact: true }).fill(project.link);
  for (const skill of project.skills ?? []) {
    await f.getByLabel("Skills used", { exact: true }).fill(skill);
    await f.getByRole("button", { name: "Add skill", exact: true }).click();
  }
  const bullets = project.bullets ?? ["Built it"];
  for (const [index, bullet] of bullets.entries()) {
    if (index > 0) await f.getByRole("button", { name: "Add accomplishment" }).click();
    await f.getByLabel(`Accomplishment ${index + 1}`, { exact: true }).fill(bullet);
  }
  await f.getByRole("button", { name: "Save", exact: true }).click();
}

test.describe("US5 projects", () => {
  test("US5-1: a project with a link and two accomplishments is listed", async ({ page }) => {
    await reachStep(page, "proj-1", "projects");
    await addProject(page, { name: "Resume Builder", link: "example.dev/resume", bullets: ["Parsed transcripts", "Shipped it"] });
    await expect(page.getByRole("heading", { name: "Resume Builder", level: 3 })).toBeVisible();
    await page.reload();
    await expect(page.getByText("https://example.dev/resume")).toBeVisible();
    await expect(page.getByText("Parsed transcripts")).toBeVisible();
  });

  test("US5-2: a link that isn't a web address names the field", async ({ page }) => {
    await reachStep(page, "proj-2", "projects");
    await addProject(page, { name: "Broken Link", link: "not a link" });
    await expect(form(page).getByLabel("Link", { exact: true })).toHaveAccessibleDescription(/Link must be a web address/);
  });

  test("US5-3: edit and delete", async ({ page }) => {
    await reachStep(page, "proj-3", "projects");
    await addProject(page, { name: "Old Name" });
    await expect(page.getByRole("heading", { name: "Old Name", level: 3 })).toBeVisible();
    await page.getByRole("link", { name: "Edit Old Name" }).click();
    await expect(page).toHaveURL(/\/profile\/project\/[0-9a-f-]{36}$/);
    const edit = page.getByRole("form", { name: "Edit project" });
    await edit.getByLabel("Project name", { exact: true }).fill("New Name");
    await edit.getByRole("button", { name: "Save", exact: true }).click();
    await expect(edit.getByText("Saved.")).toBeVisible();

    await page.goto("/profile");
    await page.getByRole("button", { name: "Delete New Name" }).click();
    await page.getByRole("group", { name: "Confirm deleting New Name" }).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("heading", { name: "New Name", level: 3 })).toHaveCount(0);
  });

  test("US5-4/US5-5: skills are suggested, reused, and appear in the Skills section", async ({ page }) => {
    await reachStep(page, "proj-4", "projects");
    await addProject(page, { name: "First", skills: ["TypeScript"] });
    await expect(page.getByRole("heading", { name: "First", level: 3 })).toBeVisible();

    // The saved skill is offered as a suggestion, and typing it in another case reuses it.
    await expect(form(page).locator("datalist option[value='TypeScript']")).toHaveCount(1);
    await addProject(page, { name: "Second", skills: ["typescript"] });
    await expect(page.getByRole("heading", { name: "Second", level: 3 })).toBeVisible();

    await page.goto("/profile");
    const skills = page.getByRole("list", { name: "Your skills" });
    await expect(skills.getByText("TypeScript", { exact: true })).toHaveCount(1);
  });

  test("US5-6: the keyboard moves a project, and the order holds after reload", async ({ page }) => {
    await reachStep(page, "proj-6", "projects");
    for (const name of ["Alpha", "Beta"]) {
      await addProject(page, { name });
      await expect(page.getByRole("heading", { name, level: 3 })).toBeVisible();
    }
    expect(await cardTitles(page)).toEqual(["Alpha", "Beta"]);

    await page.getByRole("button", { name: "Move Alpha down" }).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => cardTitles(page)).toEqual(["Beta", "Alpha"]);
    // Focus stays on the moved item, now at the end, so its other button.
    await expect(page.getByRole("button", { name: "Move Alpha up" })).toBeFocused();

    await page.reload();
    expect(await cardTitles(page)).toEqual(["Beta", "Alpha"]);
  });
});
