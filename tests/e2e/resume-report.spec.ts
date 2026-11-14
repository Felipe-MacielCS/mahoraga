import { expect, test } from "@playwright/test";
import { deleteCreatedUsers, generateAndWait, jobText, matchReport, previewPdfText, signInWithProfile } from "./resume-fixtures";

// User Story 2 (spec.md): next to the resume, what the job asks for that
// the profile doesn't show, what Mahoraga can't check, and ideas.

test.afterAll(deleteCreatedUsers);

test("US2-1 to US2-4: the report groups unmet requirements, unchecked ones and ideas", async ({ page }) => {
  await signInWithProfile(page, "rreport-1");
  await generateAndWait(page, jobText("with-certification", "certification"));
  const report = matchReport(page);

  const unmet = report.getByRole("region", { name: "Requirements not found in your profile" });
  await expect(unmet).toContainText("Familiarity with SIEM tools such as Splunk");
  expect(await previewPdfText(page)).not.toContain("Splunk");

  const notChecked = report.getByRole("region", { name: "Not checked: your profile doesn't record this" });
  await expect(notChecked).toContainText("CompTIA Security+ certification required");
  await expect(notChecked).toContainText("Must be authorized to work in the US without sponsorship");
  await expect(unmet).not.toContainText("Security+");

  const ideas = report.getByRole("region", { name: "Ideas to strengthen this resume" });
  await expect(ideas).toContainText("If you have used Splunk or another SIEM tool");
});

test("US2-5: each missing requirement links to the profile, and the report says to generate again (FR-025b)", async ({ page }) => {
  await signInWithProfile(page, "rreport-3");
  await generateAndWait(page, jobText("software-intern", "clean"));
  const unmet = matchReport(page).getByRole("region", { name: "Requirements not found in your profile" });
  const docker = unmet.getByRole("listitem").filter({ hasText: "Experience with Docker" });
  await expect(docker.getByRole("link", { name: "Add to your profile" })).toHaveAttribute("href", "/profile#skills");
  await expect(matchReport(page)).toContainText("Added something? Generate again to use it.");
});

test("US2-6: a profile too short to fill the page gets a note saying so (FR-025a)", async ({ page }) => {
  await signInWithProfile(page, "rreport-4");
  await generateAndWait(page, jobText("software-intern", "clean"));
  await expect(matchReport(page)).toContainText("Your page isn't full");
});

test("requirement text from the job description is shown as plain text", async ({ page }) => {
  await signInWithProfile(page, "rreport-2");
  await generateAndWait(page, jobText("software-intern", "clean"));
  await expect(matchReport(page).getByRole("region", { name: "Requirements not found in your profile" })).toContainText(
    "Experience with Docker",
  );
  await expect(matchReport(page).locator("b, script, img")).toHaveCount(0);
});
