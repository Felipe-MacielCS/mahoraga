import { expect, type Page } from "@playwright/test";
import { uniqueEmail } from "../helpers/supabase";

// Helpers for the profile e2e suites (feature 002). Every account is a fresh
// fake .test address (Constitution V).

export const profilePassword = "profile-e2e-password-1";

/** Signs up a brand-new account through the UI and waits for the contact step. */
export async function signUpNewUser(page: Page, tag: string): Promise<string> {
  const email = uniqueEmail(tag);
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(profilePassword);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/setup/contact");
  return email;
}

/** Saves a full name on the contact step and waits for the experience step. */
export async function saveContactStep(page: Page, fullName = "Avery Example") {
  await page.getByLabel("Full name", { exact: true }).fill(fullName);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL("/setup/experience");
}

const SETUP_ORDER = ["experience", "education", "projects", "skills", "transcript"] as const;

/** A new account with contact saved, skipped forward to `step`. */
export async function reachStep(page: Page, tag: string, step: (typeof SETUP_ORDER)[number]): Promise<string> {
  const email = await signUpNewUser(page, tag);
  await saveContactStep(page);
  for (const current of SETUP_ORDER) {
    if (current === step) break;
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(page).toHaveURL(`/setup/${SETUP_ORDER[SETUP_ORDER.indexOf(current) + 1]}`);
  }
  return email;
}

/** The titles of the entry cards on the page, in order. */
export async function cardTitles(page: Page): Promise<string[]> {
  return page.locator("ul > li > h3").allTextContents();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
}

export async function signIn(page: Page, email: string, password = profilePassword) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
