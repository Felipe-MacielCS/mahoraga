import { expect, test } from "@playwright/test";
import { adminClient } from "../helpers/supabase";
import { deleteCreatedUsers, signInWithProfile } from "./resume-fixtures";

// "My resumes" as a grid (feature 004 user testing, FR-030): 12 per page,
// 4 columns on a wide screen, each card with its title (opening the resume),
// Download and Delete, and page links. Rows are inserted directly: the grid
// reads only titles, dates and fingerprints, never the resume text.

test.afterAll(deleteCreatedUsers);

const shown = (locator: import("@playwright/test").Locator) => locator.filter({ visible: true });

test("12 resumes to a page in a 4-column grid, with page links, download, open and delete", async ({ page }) => {
  const { userId } = await signInWithProfile(page, "rgrid");
  const now = Date.now();
  const rows = Array.from({ length: 13 }, (_, i) => ({
    user_id: userId,
    status: "saved",
    company: `Example Company ${i + 1}`,
    job_title: `Example Role ${i + 1}`,
    job_description: "A fake job description for the grid test. ".repeat(6),
    content: {},
    report: {},
    fingerprints: {},
    prompt_version: "test",
    model: "fake-model",
    created_at: new Date(now - i * 3_600_000).toISOString(),
    saved_at: new Date(now - i * 3_600_000).toISOString(),
  }));
  const inserted = await adminClient().from("tailored_resumes").insert(rows);
  expect(inserted.error).toBeNull();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/resumes");
  const cards = shown(page.getByRole("listitem"));
  await expect(cards).toHaveCount(12);
  // Newest first, and four cards share the first row.
  await expect(cards.first()).toContainText("Example Role 1");
  const tops = await Promise.all([0, 1, 2, 3, 4].map(async (i) => (await cards.nth(i).boundingBox())?.y));
  expect(new Set(tops.slice(0, 4)).size).toBe(1);
  expect(tops[4]).toBeGreaterThan(tops[0] ?? 0);

  if (process.env.JOBS_LAYOUT_SHOTS) await page.screenshot({ path: `${process.env.JOBS_LAYOUT_SHOTS}/resumes-grid.png`, fullPage: true });

  const first = cards.first();
  await expect(first.getByRole("link", { name: "Example Role 1 at Example Company 1", exact: true })).toHaveAttribute("href", /\/resumes\/[0-9a-f-]{36}$/);
  await expect(first.getByRole("link", { name: /Download Example Role 1/ })).toHaveAttribute("href", /\/api\/resumes\/[0-9a-f-]{36}\/pdf$/);

  // Page 2 has the 13th.
  const pages = shown(page.getByRole("navigation", { name: "Resume pages" }));
  await expect(pages.getByRole("link", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL("/resumes?page=2");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Example Role 13");

  // Deleting the only resume on page 2 shows page 1 again, now without page links.
  await cards.first().getByRole("button", { name: "Delete Example Role 13 at Example Company 13" }).click();
  await page.getByRole("group", { name: /Confirm deleting/ }).getByRole("button", { name: "Delete" }).click();
  await expect(cards).toHaveCount(12);
  await expect(shown(page.getByRole("navigation", { name: "Resume pages" }))).toHaveCount(0);
});
