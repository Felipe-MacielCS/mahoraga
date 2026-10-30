import { expect, test } from "@playwright/test";
import { createPasswordUser, deleteUser, uniqueEmail } from "../helpers/supabase";
import { fillSignIn, formAlert } from "./fixtures";

const RATE_LIMITED = "Too many attempts. Try again in 15 minutes or reset your password.";

test("FR-008: repeated failures block further attempts, even with the right password", async ({ page }) => {
  const email = uniqueEmail("lock");
  const password = "lockout-password-1";
  const id = await createPasswordUser(email, password);
  try {
    await page.goto("/");
    for (let attempt = 1; attempt <= 5; attempt++) {
      await fillSignIn(page, email, `wrong-password-${attempt}`);
      await expect(formAlert(page)).toHaveText("Email or password is incorrect.");
    }
    await fillSignIn(page, email, "wrong-password-6");
    await expect(formAlert(page)).toHaveText(RATE_LIMITED);

    await fillSignIn(page, email, password);
    await expect(formAlert(page)).toHaveText(RATE_LIMITED);
    await expect(page).not.toHaveURL("/dashboard");
  } finally {
    await deleteUser(id);
  }
});
