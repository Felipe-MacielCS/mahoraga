import { expect, test } from "@playwright/test";
import {
  deleteCreatedUsers,
  generate,
  generateAndWait,
  jobText,
  previewPdfText,
  resumePdf,
  resumePreview,
  signInWithProfile,
} from "./resume-fixtures";

// User Story 1 (spec.md): paste a job description and get a verified,
// one-page resume built only from the profile. The preview is the PDF
// itself (FR-024a).

test.afterAll(deleteCreatedUsers);

test("US1-1: generating shows the wheel, then the resume PDF", async ({ page }) => {
  await signInWithProfile(page, "rgen-1");
  await page.getByRole("link", { name: "Tailor a resume" }).click();
  await expect(page).toHaveURL("/resumes/new");
  await generate(page, jobText("software-intern", "slow"));
  await expect(page.getByText("Generating your resume… This can take up to a minute.")).toBeVisible();
  await expect(resumePreview(page)).toBeVisible({ timeout: 30_000 });
  await expect(resumePdf(page)).toHaveAttribute("src", /^\/api\/resumes\/[0-9a-f-]{36}\/pdf\?view=inline#navpanes=0&view=FitH$/);
  expect(await previewPdfText(page)).toMatch(/^JORDAN SAMPLE/);
  await expect(page.getByText("Tailored for Software Engineering Intern at Acme Robotics")).toBeVisible();
});

test("US1-3: headings, dates, skills and courses come from the profile, and a made-up number is never shown", async ({ page }) => {
  await signInWithProfile(page, "rgen-3");
  await generateAndWait(page, jobText("software-intern", "fabricated-number"));
  const text = await previewPdfText(page);
  for (const expected of [
    "Software Engineering Intern — Sample Logistics Co",
    "Jun 2025 – Aug 2025",
    "Sep 2025 – Present",
    "Example State University",
    "Aug 2023 – Expected May 2027",
    "Data Structures",
    "TypeScript",
  ]) {
    expect(text).toContain(expected);
  }
  expect(text).not.toContain("60 students");
  expect(text).toContain("40 students");
});

test("US1-4: a profile with too much content is trimmed to one page, coursework first", async ({ page }) => {
  await signInWithProfile(page, "rgen-4");
  await generateAndWait(page, jobText("software-intern", "too-long"));
  expect(await previewPdfText(page)).not.toContain("Relevant coursework");
});

test("US1-5: without accomplishments the user is told what to add instead of the form", async ({ page }) => {
  await signInWithProfile(page, "rgen-5", "empty");
  await page.goto("/resumes/new");
  await expect(page.getByText("Add at least one experience or project with an accomplishment to your profile first.")).toBeVisible();
  await expect(page.getByLabel("Job description")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add experience" })).toHaveAttribute("href", "/profile/experience/new");
  await expect(page.getByRole("link", { name: "Add a project" })).toHaveAttribute("href", "/profile/project/new");
});

test("US1-6: empty, too short and too long job descriptions are refused", async ({ page }) => {
  await signInWithProfile(page, "rgen-6");
  await page.goto("/resumes/new");
  await page.getByRole("button", { name: "Generate resume" }).click();
  await expect(page.getByText("Job description is required.")).toBeVisible();
  await generate(page, "x".repeat(199));
  await expect(page.getByText("Job description needs at least 200 characters.")).toBeVisible();
  await generate(page, "x".repeat(15_001));
  await expect(page.getByText("Job description can be at most 15,000 characters.")).toBeVisible();
  await expect(resumePreview(page)).toHaveCount(0);
});

test("US1-7: generating again replaces the resume", async ({ page }) => {
  await signInWithProfile(page, "rgen-7");
  await generateAndWait(page, jobText("with-certification", "certification"));
  await expect(page.getByText("Tailored for Junior Security Analyst at Example Security Partners")).toBeVisible();
  await generate(page, jobText("software-intern", "clean"));
  await expect(page.getByText("Tailored for Software Engineering Intern at Acme Robotics")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Example Security Partners")).toHaveCount(0);
});

test("US1-8: the latest unsaved resume and its job description come back after a reload and in a new tab", async ({ page, context }) => {
  await signInWithProfile(page, "rgen-8");
  const job = jobText("software-intern");
  await generateAndWait(page, job);
  await page.reload();
  await expect(resumePreview(page)).toBeVisible();
  await expect(page.getByLabel("Job description")).toHaveValue(job);
  const second = await context.newPage();
  await second.goto("/resumes/new");
  await expect(resumePdf(second)).toBeVisible();
  expect(await previewPdfText(second)).toContain("Fixed 15 bugs reported by the operations team");
});

test("a job description in another language still produces a resume", async ({ page }) => {
  await signInWithProfile(page, "rgen-9");
  await generateAndWait(page, jobText("spanish"));
  expect(await previewPdfText(page)).toContain("EXPERIENCE");
});

test("a rich profile fills its page with its own content (FR-016a)", async ({ page }) => {
  await signInWithProfile(page, "rgen-10", "full");
  await generateAndWait(page, jobText("software-intern", "full"));
  const text = await previewPdfText(page);
  // Added by the fill pass, as written in the profile.
  expect(text).toContain("Lab Assistant — Example State University Physics Department");
  await expect(page.getByText("Your page isn't full")).toHaveCount(0);
});
