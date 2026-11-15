import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb, withRls } from "@/db/client";
import { getLatestUnsaved, getResume, saveUnsaved } from "@/db/queries/resumes";
import { tailoredResumes } from "@/db/schema";
import { generateResumeFor } from "@/lib/resume/generate.server";
import { jobText, seedProfile } from "../helpers/seed-profile";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// Feature 004 FR-023 to FR-026, research.md §R8 (003's pipeline, extended):
// a resume made from a found job stores a snapshot of the job, takes its
// company and title as the suggestion, and keeps the job when saved and
// when regenerated.

const password = "resume-source-job-password-1";
const sourceJob = {
  title: "Software Engineering Intern",
  company: "Example Robotics",
  url: "https://job-boards.greenhouse.io/examplerobotics/jobs/5001",
  source: "greenhouse",
};

let userId: string;
let token: string;

beforeAll(async () => {
  const email = uniqueEmail("rsrcjob");
  userId = await createPasswordUser(email, password);
  await seedProfile(userId, "student");
  token = (await signedInClient(email, password)).session.access_token;
});

afterAll(async () => {
  await deleteUser(userId);
});

describe("a resume made from a found job", () => {
  it("stores the job snapshot and suggests the job's own company and title", async () => {
    const result = await generateResumeFor({ id: userId }, token, jobText("software-intern", "clean"), { sourceJob });
    expect(result.ok).toBe(true);
    const latest = await withRls(token, getLatestUnsaved);
    expect(latest?.sourceJob).toEqual(sourceJob);
    // The fake AI's own reading says "Acme Robotics"; the found job wins.
    expect(latest).toMatchObject({ suggestedCompany: "Example Robotics", suggestedJobTitle: "Software Engineering Intern" });
  });

  it("keeps the job when saved", async () => {
    const latest = await withRls(token, getLatestUnsaved);
    if (!latest) throw new Error("no unsaved resume");
    const saved = await saveUnsaved(userId, latest.id, { company: "Example Robotics", jobTitle: "Software Engineering Intern" });
    if (!saved.ok) throw new Error(saved.code);
    expect((await withRls(token, (tx) => getResume(tx, saved.id)))?.sourceJob).toEqual(sourceJob);
  });

  it("keeps the job when the saved resume is regenerated and the regeneration saved", async () => {
    const [saved] = await adminDb.select().from(tailoredResumes).where(eq(tailoredResumes.userId, userId));
    const again = await generateResumeFor({ id: userId }, token, saved.jobDescription, { regeneratesId: saved.id, sourceJob });
    if (!again.ok || !again.data) throw new Error("regeneration failed");
    const replaced = await saveUnsaved(userId, again.data.id, { company: "x", jobTitle: "y" });
    if (!replaced.ok) throw new Error(replaced.code);
    expect(replaced.id).toBe(saved.id);
    expect((await withRls(token, (tx) => getResume(tx, saved.id)))?.sourceJob).toEqual(sourceJob);
  });

  it("leaves a resume from a pasted description without a job", async () => {
    await generateResumeFor({ id: userId }, token, jobText("software-intern", "clean"));
    const latest = await withRls(token, getLatestUnsaved);
    expect(latest?.sourceJob).toBeNull();
    expect(latest?.suggestedCompany).toBe("Acme Robotics");
  });
});
