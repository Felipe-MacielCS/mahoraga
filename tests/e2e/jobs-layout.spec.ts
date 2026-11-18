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

  // The top bar keeps room to spare: it also fits 320 px. Text widths differ a
  // little between Windows and Linux, and 360 px alone once passed on Windows
  // but overflowed on CI.
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await overflowing(page)).toEqual([]);
  await expect(page.getByRole("link", { name: "Jobs", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});

test("on a wide screen the page fits the window: the list scrolls on its own beside a search panel that stays put", async ({ page }) => {
  await signInWithProfile(page, "jwide");
  await page.setViewportSize({ width: 1440, height: 900 });
  await findJobs(page);
  await expect(jobCards(page).first()).toBeVisible();
  const shots = process.env.JOBS_LAYOUT_SHOTS;
  if (shots) await page.screenshot({ path: `${shots}/jobs-1440.png` });

  // The column that holds the list is its own scroll area.
  const column = page.locator("section[aria-labelledby='job-list-heading']").filter({ visible: true }).locator("..");
  const findButton = page.getByRole("button", { name: /Find jobs/ }).filter({ visible: true });
  const panelTop = (await findButton.boundingBox())?.y;
  expect((await column.boundingBox())?.x ?? 0).toBeGreaterThan((await findButton.boundingBox())?.x ?? 0);

  await column.hover();
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => column.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect((await findButton.boundingBox())?.y).toBe(panelTop);

  // The page itself never scrolls, and the panels end near the bottom of the window.
  for (const [width, height] of [[1440, 900], [1366, 768], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    const { scrollable, panelBottom } = await page.evaluate(() => ({
      scrollable: document.documentElement.scrollHeight - window.innerHeight,
      panelBottom: document.querySelector("section[aria-labelledby='job-list-heading']")!.parentElement!.parentElement!.getBoundingClientRect().bottom,
    }));
    expect(scrollable, `page scrolls at ${width}x${height}`).toBeLessThanOrEqual(0);
    expect(height - panelBottom, `gap under the panels at ${width}x${height}`).toBeLessThanOrEqual(40);
    if (shots) await page.screenshot({ path: `${shots}/jobs-${width}.png` });
  }
});
