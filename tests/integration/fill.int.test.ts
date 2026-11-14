import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRls } from "@/db/client";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { getResume } from "@/db/queries/resumes";
import { measureFill } from "@/lib/resume/fill";
import { generateResumeFor } from "@/lib/resume/generate.server";
import { jobText, seedProfile } from "../helpers/seed-profile";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-016a, FR-025a, SC-012 through the whole pipeline: a rich profile fills
// its one page; a short one says the page isn't full.

const password = "fill-int-password-1";
const users: string[] = [];

async function generateFor(profile: "full" | "student", answer: string) {
  const email = uniqueEmail(`fill-${profile}`);
  const userId = await createPasswordUser(email, password);
  users.push(userId);
  await seedProfile(userId, profile);
  const token = (await signedInClient(email, password)).session.access_token;
  const result = await generateResumeFor({ id: userId }, token, jobText("software-intern", answer));
  if (!result.ok || !result.data) throw new Error(`generation failed: ${JSON.stringify(result)}`);
  const id = result.data.id;
  return withRls(token, async (tx) => ({ resume: await getResume(tx, id), profile: await loadProfileForResume(tx) }));
}

beforeAll(() => {
  users.length = 0;
});

afterAll(async () => {
  await Promise.all(users.map(deleteUser));
});

describe("filling the page", () => {
  it("fills a rich profile's resume to at least 90% of one page (SC-012)", async () => {
    const { resume, profile } = await generateFor("full", "full");
    const measured = await measureFill(resume!.content, profile.contact!);
    expect(measured.pages).toBe(1);
    expect(measured.fill).toBeGreaterThanOrEqual(0.9);
    expect(resume!.report.pageNotFull).toBeUndefined();
  }, 120_000);

  it("says the page isn't full only when it isn't (FR-025a)", async () => {
    const { resume, profile } = await generateFor("student", "clean");
    const measured = await measureFill(resume!.content, profile.contact!);
    expect(measured.pages).toBe(1);
    expect(resume!.report.pageNotFull === true).toBe(measured.fill < 0.9);
  }, 120_000);
});
