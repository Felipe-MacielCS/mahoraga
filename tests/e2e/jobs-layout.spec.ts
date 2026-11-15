import { expect, test } from "@playwright/test";
import { card, clearFakeOverride, deleteCreatedUsers, findJobs, jobCards, openJob, resetJobCache, signInWithProfile } from "./jobs-fixtures";

// T050 (Constitution XI, WCAG AA): the job pages fit a 360 px phone without
// sideways scrolling, keep one h1, and give the card buttons 44 px targets.

test.beforeEach(async () => {
  clearFakeOverride();
  await resetJobCache();
});

test.afterAll(deleteCreatedUsers);

/** Elements that stick out past the right edge; empty when nothing scrolls sideways. */
const overflowing = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.body.querySelectorAll("*")]
      .filter((el) => el.getBoundingClientRect().right > width + 1 && el.getClientRects().length > 0)
      .filter((el) => getComputedStyle(el).position !== "fixed" && !el.closest(".sr-only"))
      .map((el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${(el.textContent ?? "").trim().slice(0, 30)}"`)
      .slice(0, 5);
  });

test("the list and a description page fit 360 px, with one h1 and 44 px buttons", async ({ page }) => {
  await signInWithProfile(page, "jlayout");
  await page.setViewportSize({ width: 360, height: 800 });
  await findJobs(page);
  await expect(jobCards(page).first()).toBeVisible();
  expect(await overflowing(page)).toEqual([]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

  const first = card(page, "Software Engineering Intern");
  for (const target of [first.getByRole("link", { name: /Read job description/ }), first.getByRole("button", { name: /Tailor resume/ })]) {
    const box = await target.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  await openJob(page, "Software Engineering Intern");
  expect(await overflowing(page)).toEqual([]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
});
