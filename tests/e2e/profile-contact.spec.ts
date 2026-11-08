import { expect, type Page, test } from "@playwright/test";
import { signIn, signOut, signUpNewUser } from "./profile-fixtures";

// User Story 1: enter contact details (spec.md US1-1 to US1-6, SC-001).
// Field errors are linked to their field (aria-describedby), so each check
// reads the field's accessible description.

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

test.describe("US1 contact details", () => {
  test("US1-1: the contact form starts with the sign-in email and nothing else", async ({ page }) => {
    const email = await signUpNewUser(page, "contact-1");
    await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
    await expect(field(page, "Contact email")).toHaveValue(email);
    for (const label of ["Full name", "Preferred name", "Phone", "LinkedIn", "GitHub", "Portfolio or website"]) {
      await expect(field(page, label)).toHaveValue("");
    }
  });

  test("US1-2: a full name alone is enough to continue, and it is kept (SC-001)", async ({ page }) => {
    const started = Date.now();
    await signUpNewUser(page, "contact-2");
    await field(page, "Full name").fill("Avery Example");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL("/setup/experience");
    expect(Date.now() - started).toBeLessThan(60_000);

    await page.goto("/setup/contact");
    await expect(field(page, "Full name")).toHaveValue("Avery Example");
  });

  test("US1-3: an empty name or a bad email names the field and saves nothing", async ({ page }) => {
    await signUpNewUser(page, "contact-3");
    await field(page, "Contact email").fill("not-an-email");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL("/setup/contact");
    await expect(field(page, "Full name")).toHaveAccessibleDescription("Full name is required.");

    await field(page, "Full name").fill("Avery Example");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL("/setup/contact");
    await expect(field(page, "Contact email")).toHaveAccessibleDescription(/Enter an email address/);
  });

  test("US1-4: a LinkedIn link that is not LinkedIn, or a bad phone, names the field", async ({ page }) => {
    await signUpNewUser(page, "contact-4");
    await field(page, "Full name").fill("Avery Example");
    await field(page, "LinkedIn").fill("github.com/x");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(field(page, "LinkedIn")).toHaveAccessibleDescription(/Enter a LinkedIn address/);

    await field(page, "LinkedIn").fill("linkedin.com/in/example");
    await field(page, "Phone").fill("12345");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(field(page, "Phone")).toHaveAccessibleDescription(/Enter a phone number/);
    await expect(page).toHaveURL("/setup/contact");
  });

  test("US1-5: a preferred name is shown as the name on resumes", async ({ page }) => {
    await signUpNewUser(page, "contact-5");
    await field(page, "Full name").fill("Avery Example");
    await field(page, "Preferred name").fill("Ave");
    await expect(page.getByText("Shown on resumes as Ave")).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL("/setup/experience");
    await page.goto("/setup/contact");
    await expect(field(page, "Full name")).toHaveValue("Avery Example");
    await expect(page.getByText("Shown on resumes as Ave")).toBeVisible();
  });

  test("typing survives a save that never completes (FR-012c)", async ({ page }) => {
    await signUpNewUser(page, "contact-7");
    // Drop the contact form's save request (React sends its fields as
    // "1_inSetup" and so on), as if the connection failed. Everything else,
    // including the draft save, passes through untouched (fallback, not continue).
    await page.route("**/setup/contact", async (route) => {
      const request = route.request();
      if (request.method() === "POST" && (request.postData() ?? "").includes('inSetup"')) return route.abort();
      return route.fallback();
    });
    await field(page, "Full name").fill("Avery Example");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    // The form stays, says the save failed, and keeps the typing (spec Edge Case "Save fails").
    await expect(page.getByText("Something went wrong. Your typing is kept; try again.")).toBeVisible();
    await expect(field(page, "Full name")).toHaveValue("Avery Example");
    await page.unrouteAll();
    await page.goto("/setup/contact");
    await expect(field(page, "Full name")).toHaveValue("Avery Example");
  });

  test("US1-6: changing the contact email leaves the sign-in email alone", async ({ page }) => {
    const signInEmail = await signUpNewUser(page, "contact-6");
    await field(page, "Full name").fill("Avery Example");
    await field(page, "Contact email").fill("avery.resume@example.test");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL("/setup/experience");

    await signOut(page);
    await signIn(page, signInEmail);
    await expect(page).toHaveURL(/\/setup\//);
    await page.goto("/setup/contact");
    await expect(field(page, "Contact email")).toHaveValue("avery.resume@example.test");
  });
});
