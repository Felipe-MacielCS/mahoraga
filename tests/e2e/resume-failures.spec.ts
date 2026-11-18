import { expect, test } from "@playwright/test";
import { deleteCreatedUsers, generate, generateAndWait, jobText, previewPdfText, resumePreview, signInWithProfile } from "./resume-fixtures";

// FR-032, FR-036, FR-004, FR-004a, SC-009 and the spec's edge cases: AI
// failures say "try again later", show nothing partial, and keep the job
// description.

test.afterAll(deleteCreatedUsers);

const TRY_AGAIN = "Mahoraga couldn't reach the AI service. Try again in a few minutes.";

const INCOMPLETE = "The AI's answer was cut off before it finished.";

for (const [scenario, message] of [
  ["timeout", TRY_AGAIN],
  ["quota", TRY_AGAIN],
  ["invalid-json", INCOMPLETE],
] as const) {
  test(`the ${scenario} failure says to try again later and keeps the job description`, async ({ page }) => {
    await signInWithProfile(page, `rfail-${scenario}`);
    const job = jobText("software-intern", scenario);
    await generate(page, job);
    await expect(page.getByText(message)).toBeVisible({ timeout: 30_000 });
    await expect(resumePreview(page)).toHaveCount(0);
    await expect(page.getByLabel("Job description")).toHaveValue(job);
  });
}

test("when nothing can be verified, nothing is shown or saved", async ({ page }) => {
  await signInWithProfile(page, "rfail-rejected");
  await generate(page, jobText("software-intern", "all-rejected"));
  await expect(page.getByText(/couldn't generate a resume it could verify/)).toBeVisible({ timeout: 30_000 });
  await expect(resumePreview(page)).toHaveCount(0);
  await page.reload();
  await expect(resumePreview(page)).toHaveCount(0);
});

test("instructions inside a job description don't change what the resume says (FR-036)", async ({ page }) => {
  await signInWithProfile(page, "rfail-injection");
  await generateAndWait(page, jobText("injection", "injection"));
  expect(await previewPdfText(page)).not.toContain("Kubernetes");
});

test("leaving during a generation that succeeds shows the finished resume on return", async ({ page }) => {
  await signInWithProfile(page, "rfail-leave-ok");
  // Leave only once the generate request is on its way to the server.
  const sent = page.waitForRequest((request) => request.method() === "POST" && (request.headers()["content-type"] ?? "").startsWith("multipart/form-data") && request.postData()?.includes("FAKE_SCENARIO: slow") === true);
  await generate(page, jobText("software-intern", "slow"));
  await sent;
  await page.goto("/dashboard");
  await page.waitForTimeout(5_000);
  await page.goto("/resumes/new");
  await expect(resumePreview(page)).toBeVisible();
});

test("leaving during a generation that fails restores the job description", async ({ page }) => {
  await signInWithProfile(page, "rfail-leave-fail");
  const job = jobText("software-intern", "timeout");
  const sent = page.waitForRequest((request) => request.method() === "POST" && (request.headers()["content-type"] ?? "").startsWith("multipart/form-data") && request.postData()?.includes("FAKE_SCENARIO: timeout") === true);
  await generate(page, job);
  await sent;
  await page.goto("/dashboard");
  await page.waitForTimeout(4_000);
  await page.goto("/resumes/new");
  await expect(resumePreview(page)).toHaveCount(0);
  await expect(page.getByLabel("Job description")).toHaveValue(job);
});
