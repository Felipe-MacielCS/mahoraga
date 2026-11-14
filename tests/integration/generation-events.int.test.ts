import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { generationEvents, tailoredResumes } from "@/db/schema";
import { generateResumeFor } from "@/lib/resume/generate.server";
import { jobText, seedProfile } from "../helpers/seed-profile";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-037, SC-006, FR-032: each generation leaves one event with its outcome
// and counts, and never any text from the job, the profile or the contact
// details. Uses the fake AI adapter's scripted answers.

const password = "generation-events-password-1";

let userId: string;
let token: string;

beforeAll(async () => {
  const email = uniqueEmail("gevents");
  userId = await createPasswordUser(email, password);
  await seedProfile(userId, "student");
  token = (await signedInClient(email, password)).session.access_token;
});

afterAll(async () => {
  await deleteUser(userId);
});

async function latestEvent() {
  const rows = await adminDb.select().from(generationEvents).where(eq(generationEvents.userId, userId));
  return rows.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
}

const FORBIDDEN_WORDS = ["Acme", "Robotics", "Resolved", "dashboard", "Jordan", "Sample", "jordan.sample", "5550100199", "linkedin", "Example State"];

function expectNoText(row: object) {
  const text = JSON.stringify(row);
  for (const word of FORBIDDEN_WORDS) expect(text).not.toContain(word);
}

describe("generation events", () => {
  it("records a clean success", async () => {
    const result = await generateResumeFor({ id: userId }, token, jobText("software-intern", "clean"));
    expect(result.ok).toBe(true);
    const event = await latestEvent();
    expect(event).toMatchObject({ outcome: "success", countsTowardLimit: true, rejectedCount: 0, retried: false, model: "fake-model" });
    expect(event.durationMs).toBeGreaterThanOrEqual(0);
    expectNoText(event);
  });

  it("records a rejected bullet, its reason, and the retry that replaced it", async () => {
    const result = await generateResumeFor({ id: userId }, token, jobText("software-intern", "fabricated-number"));
    expect(result.ok).toBe(true);
    const event = await latestEvent();
    expect(event).toMatchObject({ outcome: "success", rejectedCount: 1, retried: true, reasonCounts: { NUMBER_NOT_IN_SOURCE: 1 } });
    expectNoText(event);

    const [resume] = await adminDb.select().from(tailoredResumes).where(eq(tailoredResumes.userId, userId));
    const shown = JSON.stringify(resume.content);
    expect(shown).not.toContain("60 students");
    expect(shown).toContain("40 students");
  });

  it("records a generation where nothing survived as rejected, and keeps the previous unsaved resume", async () => {
    const before = await adminDb.select({ id: tailoredResumes.id }).from(tailoredResumes).where(eq(tailoredResumes.userId, userId));
    const result = await generateResumeFor({ id: userId }, token, jobText("software-intern", "all-rejected"));
    expect(result).toMatchObject({ ok: false, code: "GENERATION_REJECTED" });
    const event = await latestEvent();
    expect(event).toMatchObject({ outcome: "rejected", countsTowardLimit: true });
    expect(event.rejectedCount).toBeGreaterThan(0);
    expectNoText(event);
    const after = await adminDb.select({ id: tailoredResumes.id }).from(tailoredResumes).where(eq(tailoredResumes.userId, userId));
    expect(after).toEqual(before);
  });

  it.each([
    ["quota", "quota"],
    ["unavailable", "unavailable"],
    ["invalid-json", "invalid_output"],
  ])("records the %s failure and stores no resume", async (scenario, outcome) => {
    const before = await adminDb.select({ id: tailoredResumes.id }).from(tailoredResumes).where(eq(tailoredResumes.userId, userId));
    const result = await generateResumeFor({ id: userId }, token, jobText("software-intern", scenario));
    expect(result).toMatchObject({ ok: false, code: outcome === "invalid_output" ? "AI_INCOMPLETE" : "AI_UNAVAILABLE" });
    const event = await latestEvent();
    expect(event.outcome).toBe(outcome);
    expect(event.countsTowardLimit).toBe(outcome === "invalid_output");
    const after = await adminDb.select({ id: tailoredResumes.id }).from(tailoredResumes).where(eq(tailoredResumes.userId, userId));
    expect(after).toEqual(before);
  });
});
