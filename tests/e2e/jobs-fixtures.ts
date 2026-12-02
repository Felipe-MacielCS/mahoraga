import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { adminClient } from "../helpers/supabase";

// Helpers for the job-matching e2e suites (feature 004). The server runs with
// JOB_SOURCES=fake and AI_PROVIDER=fake (playwright.config.ts), so every
// search reads tests/fixtures/jobs/e2e and the fake AI's job_review answers.

export { deleteCreatedUsers, signInWithProfile } from "./resume-fixtures";

const OVERRIDE = path.join("tests", "fixtures", "jobs", "fake-sources.local.json");

/** Empties the shared posting cache and robots cache, so the next search fetches the fixtures again. */
export async function resetJobCache() {
  const admin = adminClient();
  const postings = await admin.from("job_postings").delete().not("id", "is", null);
  if (postings.error) throw new Error(`reset job_postings: ${postings.error.message}`);
  const state = await admin.from("job_source_state").delete().not("source", "is", null);
  if (state.error) throw new Error(`reset job_source_state: ${state.error.message}`);
}

/** Overrides tests/fixtures/jobs/fake-sources.json for one scenario (read on every fake request). */
export function overrideFakeSources(override: { hosts?: Record<string, string>; feeds?: Record<string, string> }) {
  writeFileSync(OVERRIDE, JSON.stringify(override, null, 2));
}

export function clearFakeOverride() {
  if (existsSync(OVERRIDE)) rmSync(OVERRIDE);
}

export const DISALLOW_ALL = {
  "boards-api.greenhouse.io": "robots-disallow.txt",
  "api.lever.co": "robots-disallow.txt",
  "remoteok.com": "robots-disallow.txt",
  "www.arbeitnow.com": "robots-disallow.txt",
};

export async function setPreferences(userId: string, values: { location?: string | null; include_remote?: boolean; remote_only?: boolean; role_kinds?: string[] }) {
  const { error } = await adminClient().from("job_preferences").upsert({ user_id: userId, ...values });
  if (error) throw new Error(`seed job_preferences: ${error.message}`);
}

/** Next keeps the previous page mounted but hidden after a client navigation; only look at what is shown. */
export const shown = (locator: Locator) => locator.filter({ visible: true });

export const jobCards = (page: Page) => shown(page.locator("li[id^='job-']"));
export const card = (page: Page, title: string) => jobCards(page).filter({ has: page.getByRole("heading", { name: title, exact: true }) });

/** The Server Action request a click on Find jobs or Save preferences sends. */
const actionDone = (page: Page) =>
  page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/jobs", { timeout: 45_000 });

/** Opens a job's description page from its card and waits for it. */
export async function openJob(page: Page, title: string) {
  await card(page, title).getByRole("link", { name: /Read job description/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

/** Clicks Find jobs on /jobs and waits until the search has finished and the page shows it. */
export async function findJobs(page: Page) {
  if (!new URL(page.url()).pathname.endsWith("/jobs")) await page.goto("/jobs");
  const done = actionDone(page);
  await page.getByRole("button", { name: "Find jobs" }).click();
  await done;
  await expect(page.getByText(/Adapting to your profile/)).toBeHidden({ timeout: 45_000 });
}
