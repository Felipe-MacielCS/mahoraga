import { expect, type Page, test } from "@playwright/test";
import { saveContactStep, signIn, signOut, signUpNewUser } from "./profile-fixtures";

// User Story 2: guided setup, resuming where you left off, editing later
// (spec.md US2-1 to US2-6, FR-010 to FR-013).

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const reminder = (page: Page) => page.getByText("Finish setting up your profile");

/** Skips from the current step to the end of setup. */
async function skipTo(page: Page, steps: string[]) {
  for (const step of steps) {
    await expect(page).toHaveURL(`/setup/${step}`);
    await button(page, "Skip").click();
  }
}

test.describe("US2 guided setup", () => {
  test("US2-1: contact, then skipping every other step, lands on the dashboard", async ({ page }) => {
    await signUpNewUser(page, "setup-1");
    await expect(button(page, "Skip")).toHaveCount(0); // contact can't be skipped (FR-010)
    await saveContactStep(page);
    await skipTo(page, ["experience", "education", "projects", "skills", "transcript"]);
    await expect(page).toHaveURL("/dashboard");
    await expect(reminder(page)).toHaveCount(0);
  });

  test("US2-3: signing in again resumes at the step reached, with saved answers", async ({ page }) => {
    const email = await signUpNewUser(page, "setup-3");
    await saveContactStep(page);
    await button(page, "Skip").click();
    await expect(page).toHaveURL("/setup/education");

    await signOut(page);
    await signIn(page, email);
    await expect(page).toHaveURL("/setup/education");
    const stepper = page.getByRole("navigation", { name: "Profile setup steps" });
    await expect(stepper.getByRole("link", { name: /Experience\s*Skipped/ })).toBeVisible();

    await stepper.getByRole("link", { name: /Contact/ }).click();
    await expect(page).toHaveURL("/setup/contact");
    await expect(field(page, "Full name")).toHaveValue("Avery Example");
  });

  test("Back and Next move between steps without losing progress", async ({ page }) => {
    await signUpNewUser(page, "setup-back");
    await saveContactStep(page);
    await button(page, "Skip").click();
    await expect(page).toHaveURL("/setup/education");
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL("/setup/experience");
    await button(page, "Next").click();
    await expect(page).toHaveURL("/setup/education");
    // Experience was finished with Next, so it is no longer marked skipped.
    const stepper = page.getByRole("navigation", { name: "Profile setup steps" });
    await expect(stepper.getByText("Skipped")).toHaveCount(0);
  });

  test("US2-4: after finishing, signing in goes to the dashboard", async ({ page }) => {
    const email = await signUpNewUser(page, "setup-4");
    await saveContactStep(page);
    await skipTo(page, ["experience", "education", "projects", "skills"]);
    await expect(page).toHaveURL("/setup/transcript");
    await button(page, "Finish").click();
    await expect(page).toHaveURL("/dashboard");

    await signOut(page);
    await signIn(page, email);
    await expect(page).toHaveURL("/dashboard");
    await page.goto("/setup");
    await expect(page).toHaveURL("/dashboard");
  });

  test("a step after the one reached redirects to the reached step", async ({ page }) => {
    await signUpNewUser(page, "setup-gate");
    await page.goto("/setup/experience");
    await expect(page).toHaveURL("/setup/contact");

    await saveContactStep(page);
    await button(page, "Skip").click();
    await expect(page).toHaveURL("/setup/education");
    await page.goto("/setup/skills");
    await expect(page).toHaveURL("/setup/education");
    await page.goto("/setup");
    await expect(page).toHaveURL("/setup/education");
  });

  test("the dashboard reminds the user to finish setup, until they do", async ({ page }) => {
    await signUpNewUser(page, "setup-remind");
    await saveContactStep(page);
    await page.goto("/dashboard");
    await expect(reminder(page)).toBeVisible();
    await page.getByRole("link", { name: "Continue setup" }).click();
    await expect(page).toHaveURL("/setup/experience");

    await skipTo(page, ["experience", "education", "projects", "skills", "transcript"]);
    await expect(page).toHaveURL("/dashboard");
    await expect(reminder(page)).toHaveCount(0);
  });
});

test.describe("US2 profile page", () => {
  test("US2-5/US2-6: the Profile link shows saved details, and edits are kept", async ({ page }) => {
    await signUpNewUser(page, "profile-page");
    await field(page, "Full name").fill("Avery Example");
    await field(page, "Phone").fill("555 123 4567");
    await button(page, "Next").click();
    await expect(page).toHaveURL("/setup/experience");

    await page.getByRole("link", { name: "Profile", exact: true }).click();
    await expect(page).toHaveURL("/profile");
    for (const heading of ["Contact", "Experience", "Education", "Projects", "Skills", "Transcript"]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    const contact = page.getByRole("region", { name: "Contact" });
    await expect(contact.getByText("Avery Example")).toBeVisible();
    await expect(contact.getByText("(555) 123-4567")).toBeVisible();
    await expect(page.getByText("Nothing added yet").first()).toBeVisible();

    // Scoped to the section: Next keeps the earlier /setup/contact page in the
    // DOM (hidden) after a client-side navigation, with its own "Full name".
    await contact.getByRole("button", { name: "Edit" }).click();
    await contact.getByLabel("Full name", { exact: true }).fill("Avery Q. Example");
    await contact.getByRole("button", { name: "Save", exact: true }).click();
    await expect(contact.getByText("Avery Q. Example")).toBeVisible();
    await expect(contact.getByLabel("Full name", { exact: true })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("region", { name: "Contact" }).getByText("Avery Q. Example")).toBeVisible();
  });

  test("a field error on the profile page names the field and saves nothing", async ({ page }) => {
    await signUpNewUser(page, "profile-error");
    await saveContactStep(page);
    await page.goto("/profile");
    const contact = page.getByRole("region", { name: "Contact" });
    await contact.getByRole("button", { name: "Edit" }).click();
    await field(page, "Full name").fill("");
    await button(page, "Save").click();
    await expect(field(page, "Full name")).toHaveAccessibleDescription("Full name is required.");
    await button(page, "Cancel").click();
    await expect(contact.getByText("Avery Example")).toBeVisible();
  });
});
