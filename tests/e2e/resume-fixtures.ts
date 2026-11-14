import { expect, type Page } from "@playwright/test";
import { extractText, getDocumentProxy } from "unpdf";
import { seedProfile } from "../helpers/seed-profile";
import { adminClient, createPasswordUser, deleteUser, uniqueEmail } from "../helpers/supabase";
import { fillSignIn } from "./fixtures";

// Helpers for the resume e2e suites (feature 003). Accounts are fresh fake
// .test addresses with an invented profile (Constitution V); every
// generation uses the fake AI adapter (playwright.config.ts).

export { jobText } from "../helpers/seed-profile";

const password = "resume-e2e-password-1";
const created: string[] = [];

/** A new account with a seeded profile, signed in on `page` and on the dashboard. */
export async function signInWithProfile(page: Page, tag: string, profile: "student" | "experienced" | "full" | "empty" = "student") {
  const email = uniqueEmail(tag);
  const userId = await createPasswordUser(email, password);
  created.push(userId);
  if (profile === "empty") {
    // Setup finished with contact details only: nothing to build bullets from (FR-002).
    const admin = adminClient();
    await admin.from("profiles").insert({ user_id: userId, full_name: "Casey Empty", contact_email: "casey@example.test", setup_step: "transcript" });
    await admin.from("users").update({ profile_setup_complete: true }).eq("id", userId);
  } else {
    await seedProfile(userId, profile);
  }
  await page.goto("/");
  await fillSignIn(page, email, password);
  // Generous: under next dev the dashboard compiles on first visit.
  await expect(page).toHaveURL("/dashboard", { timeout: 20_000 });
  return { userId, email, password };
}

export async function deleteCreatedUsers() {
  await Promise.all(created.splice(0).map(deleteUser));
}

export const resumePreview = (page: Page) => page.getByRole("region", { name: "Resume preview" });
export const matchReport = (page: Page) => page.getByRole("region", { name: "Match report" });

/** Pastes a job description on /resumes/new and generates, waiting for the result or an error. */
export async function generate(page: Page, text: string) {
  if (!page.url().endsWith("/resumes/new")) await page.goto("/resumes/new");
  await page.getByLabel("Job description").fill(text);
  await page.getByRole("button", { name: /^Generate (resume|again)$/ }).click();
}

export async function generateAndWait(page: Page, text: string) {
  await generate(page, text);
  await expect(resumePreview(page)).toBeVisible({ timeout: 30_000 });
}

/** The resume PDF shown in the preview (FR-024a). */
export const resumePdf = (page: Page) => page.getByTitle("Resume PDF");

/** The text of the PDF the preview shows, read the way a parser would. */
export async function previewPdfText(page: Page): Promise<string> {
  const src = await resumePdf(page).getAttribute("src");
  if (!src) throw new Error("no PDF preview on the page");
  const response = await page.request.get(src);
  expect(response.status()).toBe(200);
  const pdf = await getDocumentProxy(new Uint8Array(await response.body()));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}
