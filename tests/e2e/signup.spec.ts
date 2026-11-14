import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { uniqueEmail } from "../helpers/supabase";
import { formAlert } from "./fixtures";

const password = "signup-password-1";

async function accountCount(email: string) {
  const sql = postgres(process.env.DATABASE_URL ?? "", { prepare: false, max: 1 });
  try {
    const [row] = await sql<{ n: number }[]>`select count(*)::int as n from auth.users where email = ${email}`;
    return row.n;
  } finally {
    await sql.end();
  }
}

async function openSignUp(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Start adapting." })).toBeVisible();
}

async function submitSignUp(page: import("@playwright/test").Page, email: string, pw: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(pw);
  await page.getByRole("button", { name: "Create account" }).click();
}

test.describe("US1 sign up", () => {
  test("US1-1: a new visitor is signed in and lands on profile setup", async ({ page }) => {
    const started = Date.now();
    await openSignUp(page);
    await submitSignUp(page, uniqueEmail("signup"), password);
    await expect(page).toHaveURL("/setup/contact"); // feature 002: setup starts at the contact step
    await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
    expect(Date.now() - started).toBeLessThan(60_000); // SC-001
  });

  test("US1-2: an email already in use creates no account and says so", async ({ page }) => {
    const email = uniqueEmail("dup");
    await openSignUp(page);
    await submitSignUp(page, email, password);
    await expect(page).toHaveURL("/setup/contact"); // feature 002: setup starts at the contact step

    await page.context().clearCookies();
    await openSignUp(page);
    await submitSignUp(page, email.toUpperCase(), password);
    await expect(formAlert(page)).toHaveText(
      "An account already uses this email. Sign in, continue with Google, or reset your password.",
    );
    await expect(page).toHaveURL(/\/(\?.*)?$/);
    expect(await accountCount(email)).toBe(1);
  });

  test("US1-3: a malformed email or short password names the field and creates nothing", async ({ page }) => {
    await openSignUp(page);
    await submitSignUp(page, "not-an-email", password);
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();

    const email = uniqueEmail("short");
    await submitSignUp(page, email, "short12");
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Password must be at least 8 characters.")).toBeVisible();
    expect(await accountCount(email)).toBe(0);
  });
});
