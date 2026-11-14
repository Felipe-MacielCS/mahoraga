import { expect, test } from "@playwright/test";
import { extractText, getDocumentProxy } from "unpdf";
import { deleteCreatedUsers, generateAndWait, jobText, signInWithProfile } from "./resume-fixtures";

// User Story 3 (spec.md), FR-017 to FR-024, SC-004: a one-page PDF with real
// text in reading order, ATS-friendly, with the right file name.

test.afterAll(deleteCreatedUsers);

const HEADINGS = ["SUMMARY", "EDUCATION", "EXPERIENCE", "PROJECTS", "SKILLS"];

async function readPdf(bytes: Buffer) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  return { pages: pdf.numPages, text };
}

test("US3-1 to US3-3: the download is one page of text in reading order, named after the person and company", async ({ page }) => {
  await signInWithProfile(page, "rpdf-1");
  await generateAndWait(page, jobText("software-intern", "too-long"));

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Jordan_Sample_Resume_Acme_Robotics.pdf");

  const { pages, text } = await readPdf(await download.createReadStream().then(async (stream) => {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }));
  expect(pages).toBe(1);

  // The name in capitals first, then the contact line, then the sections in order (FR-019, FR-021).
  expect(text.indexOf("JORDAN SAMPLE")).toBe(0);
  expect(text).toContain("Software Engineering Intern — Sample Logistics Co");
  const email = text.indexOf("jordan.sample@example.test");
  expect(email).toBeGreaterThan(0);
  const positions = HEADINGS.map((heading) => text.indexOf(heading)).filter((i) => i >= 0);
  expect(positions.length).toBeGreaterThanOrEqual(3);
  expect(positions[0]).toBeGreaterThan(email);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  for (const word of ["linkedin.com/in/jordan-sample-example", "(555) 010-0199"]) expect(text).toContain(word);
});

test("the PDF route refuses signed-out visitors and other users", async ({ page, browser }) => {
  await signInWithProfile(page, "rpdf-2");
  await generateAndWait(page, jobText("software-intern"));
  const href = await page.getByRole("link", { name: "Download PDF" }).getAttribute("href");
  expect(href).toMatch(/^\/api\/resumes\/[0-9a-f-]{36}\/pdf$/);

  const anonymous = await browser.newContext();
  const signedOut = await anonymous.request.get(`http://localhost:3000${href}`, { maxRedirects: 0 });
  expect([401, 307]).toContain(signedOut.status());
  await anonymous.close();

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signInWithProfile(other, "rpdf-3");
  const foreign = await other.request.get(`http://localhost:3000${href}`);
  expect(foreign.status()).toBe(404);
  await otherContext.close();
});
