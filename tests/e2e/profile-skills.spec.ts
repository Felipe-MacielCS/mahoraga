import { expect, type Page, test } from "@playwright/test";
import { reachStep } from "./profile-fixtures";

// User Story 6: skills (spec.md US6-1 to US6-4, FR-019a, FR-019h).

const addForm = (page: Page) => page.getByRole("form", { name: "Add a skill" });
const skillList = (page: Page) => page.getByRole("list", { name: "Your skills" });

async function addSkill(page: Page, name: string, category = "") {
  await addForm(page).getByLabel("Skill", { exact: true }).fill(name);
  await addForm(page).getByLabel("Category", { exact: true }).fill(category);
  await addForm(page).getByRole("button", { name: "Add skill" }).click();
}

const names = async (page: Page) =>
  (await skillList(page).locator(":scope > li > span:first-child").allTextContents()).map((t) => t.split(" · ")[0]);

test.describe("US6 skills", () => {
  test("US6-1/US6-2: add skills with a category; a duplicate in another case is refused", async ({ page }) => {
    await reachStep(page, "skills-1", "skills");
    await addSkill(page, "Python", "Languages");
    await expect(skillList(page).getByText("Python")).toBeVisible();
    await expect(skillList(page).getByText("· Languages")).toBeVisible();
    await expect(addForm(page).getByLabel("Skill", { exact: true })).toHaveValue("");

    await addSkill(page, "  python ");
    await expect(addForm(page).getByLabel("Skill", { exact: true })).toHaveAccessibleDescription("That skill is already listed.");
    await expect(addForm(page).getByLabel("Skill", { exact: true })).toHaveValue("  python ");
    await expect(skillList(page).getByRole("listitem")).toHaveCount(1);
  });

  test("US6-3: removing a skill used on a project names it, then unlinks it", async ({ page }) => {
    await reachStep(page, "skills-3", "projects");
    const project = page.getByRole("form", { name: "New project" });
    await project.getByLabel("Project name", { exact: true }).fill("Data Tool");
    await project.getByLabel("Skills used", { exact: true }).fill("Pandas");
    await project.getByRole("button", { name: "Add skill", exact: true }).click();
    await project.getByLabel("Accomplishment 1", { exact: true }).fill("Cleaned data");
    await project.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Data Tool", level: 3 })).toBeVisible();

    await page.goto("/profile");
    await page.getByRole("button", { name: "Delete Pandas" }).click();
    const confirm = page.getByRole("group", { name: "Confirm deleting Pandas" });
    await expect(confirm.getByText("Used on: Data Tool. It will be removed from them.")).toBeVisible();
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(skillList(page)).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Skills" })).toHaveCount(0);
  });

  test("renaming a skill keeps it in place", async ({ page }) => {
    await reachStep(page, "skills-rename", "skills");
    await addSkill(page, "JS");
    await expect(skillList(page).getByText("JS")).toBeVisible();
    await page.getByRole("button", { name: "Edit JS" }).click();
    const edit = page.getByRole("form", { name: "Edit JS" });
    await edit.getByLabel("Skill", { exact: true }).fill("JavaScript");
    await edit.getByRole("button", { name: "Save", exact: true }).click();
    await expect(skillList(page).getByText("JavaScript")).toBeVisible();
  });

  test("US6-4: the keyboard reorders skills and the order holds", async ({ page }) => {
    await reachStep(page, "skills-4", "skills");
    for (const name of ["SQL", "Go", "Rust"]) {
      await addSkill(page, name);
      await expect(skillList(page).getByText(name, { exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: "Move Rust up" }).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => names(page)).toEqual(["SQL", "Rust", "Go"]);
    await expect(page.getByRole("button", { name: "Move Rust up" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => names(page)).toEqual(["Rust", "SQL", "Go"]);

    await page.reload();
    await expect.poll(() => names(page)).toEqual(["Rust", "SQL", "Go"]);
  });
});
