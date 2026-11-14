import { expect, type Page, test } from "@playwright/test";
import { saveContactStep, signUpNewUser } from "./profile-fixtures";

// Drafts (spec.md US2-7 to US2-9, FR-012c, FR-016, edge case "Draft and saved
// entry differ"). Auto-save runs 1.5 s after the last keystroke.

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const draftStatus = (page: Page) => page.getByRole("status").filter({ hasText: /Sav|retrying/ });

test.describe("US2 drafts", () => {
  test("US2-7/US2-8: typing is saved as a draft and restored in a new tab, even if invalid", async ({ page, context }) => {
    await signUpNewUser(page, "drafts-restore");
    await field(page, "Full name").fill("Avery Draft");
    await field(page, "Phone").fill("12");
    await expect(draftStatus(page)).toHaveText("Saved");

    await page.close();
    const again = await context.newPage();
    await again.goto("/setup/contact");
    await expect(field(again, "Full name")).toHaveValue("Avery Draft");
    await expect(field(again, "Phone")).toHaveValue("12");
  });

  test("US2-9: leaving with typing not yet saved warns, and the draft saves once back online", async ({ page, context }) => {
    await signUpNewUser(page, "drafts-offline");
    await context.setOffline(true);
    await field(page, "Full name").fill("Avery Offline");
    await expect(draftStatus(page)).toHaveText("Not saved, retrying");

    const dialog = page.waitForEvent("dialog");
    // A full page load (not a client-side link) is what fires beforeunload.
    void page.evaluate(() => window.location.reload());
    const warning = await dialog;
    expect(warning.type()).toBe("beforeunload");
    await warning.dismiss(); // stay on the page, typing intact
    await expect(field(page, "Full name")).toHaveValue("Avery Offline");

    await context.setOffline(false);
    await expect(draftStatus(page)).toHaveText("Saved");
    await page.goto("/setup/contact");
    await expect(field(page, "Full name")).toHaveValue("Avery Offline");
  });

  test("Discard changes deletes the draft and shows the saved entry again", async ({ page }) => {
    await signUpNewUser(page, "drafts-discard");
    await saveContactStep(page, "Avery Saved");
    await page.goto("/profile");
    const contact = page.getByRole("region", { name: "Contact" });
    await contact.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("button", { name: "Discard changes" })).toHaveCount(0);
    await field(page, "Full name").fill("Avery Edited");
    await expect(draftStatus(page)).toHaveText("Saved");

    // The saved entry is unchanged; the draft comes back with the form open.
    await page.reload();
    await expect(field(page, "Full name")).toHaveValue("Avery Edited");
    await page.getByRole("button", { name: "Discard changes" }).click();
    await expect(field(page, "Full name")).toHaveValue("Avery Saved");

    await page.reload();
    await expect(field(page, "Full name")).toHaveCount(0);
    await expect(contact.getByText("Avery Saved")).toBeVisible();
  });
});
