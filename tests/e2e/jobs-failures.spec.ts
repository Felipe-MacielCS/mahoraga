import { expect, test } from "@playwright/test";
import { adminClient } from "../helpers/supabase";
import {
  card,
  clearFakeOverride,
  deleteCreatedUsers,
  DISALLOW_ALL,
  findJobs,
  jobCards,
  overrideFakeSources,
  resetJobCache,
  setPreferences,
  signInWithProfile,
} from "./jobs-fixtures";

// Edge cases (spec.md): a source down, every source down, the AI quota,
// leaving during a search, and the daily limit.

test.beforeEach(async () => {
  clearFakeOverride();
  await resetJobCache();
});

test.afterEach(() => clearFakeOverride());
test.afterAll(deleteCreatedUsers);

test("a source whose robots.txt disallows us is named, and the others' results appear", async ({ page }) => {
  overrideFakeSources({ hosts: { "www.arbeitnow.com": "robots-disallow.txt" } });
  await signInWithProfile(page, "jfail-robots");
  await findJobs(page);
  await expect(page.getByText("Couldn't reach Arbeitnow. Results from the other sources are shown.")).toBeVisible();
  await expect(card(page, "Software Engineering Intern")).toHaveCount(1);
  await expect(card(page, "Werkstudent Software Development")).toHaveCount(0);
});

test("with every source down, it says to try later and the previous results stay", async ({ page }) => {
  await signInWithProfile(page, "jfail-all");
  await findJobs(page);
  const before = await jobCards(page).count();
  expect(before).toBeGreaterThan(0);

  overrideFakeSources({ hosts: DISALLOW_ALL });
  await resetJobCache();
  await findJobs(page);
  await expect(page.getByText(/couldn't reach any job source right now/i).first()).toBeVisible();
  await expect(jobCards(page)).toHaveCount(before);
  // A search that failed everywhere doesn't count toward the limit.
  await expect(page.getByText("4 searches left today")).toBeVisible();
});

test("when the AI quota runs out, jobs are listed and marked Not reviewed by the AI", async ({ page }) => {
  overrideFakeSources({ feeds: { lever: "e2e/lever-quota.json" } });
  const { userId } = await signInWithProfile(page, "jfail-quota");
  await setPreferences(userId, { location: "Quota City", include_remote: true });
  await findJobs(page);
  await expect(jobCards(page).first()).toBeVisible();
  const count = await jobCards(page).count();
  await expect(page.getByText("Not reviewed by the AI", { exact: true })).toHaveCount(count);
  // With no review, even postings the AI would reject are listed, ranked by code score.
  await expect(card(page, "Software Engineer")).toHaveCount(1);
});

test("leaving during a search and coming back shows it in progress, then the results", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "jfail-running");
  const admin = adminClient();
  const { data, error } = await admin
    .from("job_searches")
    .insert({ user_id: userId, status: "running", counts_toward_limit: true })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message);
  await page.goto("/jobs");
  await expect(page.getByText("Search in progress. Results appear here when it finishes.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Find jobs" })).toBeDisabled();
  await admin.from("job_searches").update({ status: "no_results", finished_at: new Date().toISOString() }).eq("id", data.id);
  await expect(page.getByRole("heading", { name: "No matching jobs" })).toBeVisible({ timeout: 10_000 });
});

test("after 5 searches today, it says when searching is allowed again", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "jfail-limit");
  const rows = Array.from({ length: 5 }, () => ({ user_id: userId, status: "success", counts_toward_limit: true }));
  const { error } = await adminClient().from("job_searches").insert(rows);
  if (error) throw new Error(error.message);
  await page.goto("/jobs");
  await expect(page.getByText(/You've used all 5 job searches for today\. You can search again /)).toBeVisible();
  await expect(page.getByText("0 searches left today")).toBeVisible();
  await expect(page.getByRole("button", { name: "Find jobs" })).toBeDisabled();
});
