import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { finishGeneration, generationsLeftToday, startGeneration } from "@/db/queries/generation-events";
import { generationEvents } from "@/db/schema";
import { createPasswordUser, deleteUser, signedInClient, uniqueEmail } from "../helpers/supabase";

// FR-005, research.md §R9: 20 counted generations per user per UTC day, and
// two tabs can't both get past the check.

const password = "generation-limit-password-1";
const meta = { promptVersion: "test", model: "fake-model" };

let userId: string;
let email: string;

beforeAll(async () => {
  email = uniqueEmail("glimit");
  userId = await createPasswordUser(email, password);
});

afterAll(async () => {
  await deleteUser(userId);
});

beforeEach(async () => {
  await adminDb.delete(generationEvents).where(eq(generationEvents.userId, userId));
});

async function addEvents(n: number, outcome: "success" | "unavailable" | "timeout" | "quota" | "daily_limit", startedAt = new Date()) {
  const counts = outcome === "success";
  await adminDb.insert(generationEvents).values(
    Array.from({ length: n }, () => ({ userId, outcome, countsTowardLimit: counts, startedAt, ...meta })),
  );
}

describe("daily generation limit", () => {
  it("refuses the 21st generation of the day and says when it resets", async () => {
    await addEvents(20, "success");
    const result = await startGeneration(userId, meta);
    expect(result.ok).toBe(false);
    const tomorrow = new Date();
    tomorrow.setUTCHours(24, 0, 0, 0);
    expect(!result.ok && result.resetsAt).toBe(tomorrow.toISOString());
    const [event] = await adminDb.select().from(generationEvents).where(eq(generationEvents.outcome, "daily_limit"));
    expect(event).toMatchObject({ userId, countsTowardLimit: false });
  });

  it("allows the 20th and reports what is left", async () => {
    await addEvents(19, "success");
    const result = await startGeneration(userId, meta);
    expect(result).toMatchObject({ ok: true, remaining: 0 });
  });

  it("doesn't count yesterday's generations", async () => {
    const yesterday = new Date(Date.now() - 26 * 60 * 60 * 1000);
    await addEvents(20, "success", yesterday);
    expect((await startGeneration(userId, meta)).ok).toBe(true);
  });

  it("doesn't count failures that aren't the user's fault, or refusals", async () => {
    await addEvents(5, "unavailable");
    await addEvents(5, "timeout");
    await addEvents(5, "quota");
    await addEvents(5, "daily_limit");
    await addEvents(19, "success");
    expect((await startGeneration(userId, meta)).ok).toBe(true);
  });

  it("stops counting a started generation that ends in an AI failure", async () => {
    const started = await startGeneration(userId, meta);
    if (!started.ok) throw new Error("expected to start");
    await finishGeneration(started.eventId, userId, { outcome: "quota", durationMs: 10, rejectedCount: 0, reasonCounts: {}, retried: false });
    const { session } = await signedInClient(email, password);
    expect(await generationsLeftToday(session.access_token)).toBe(20);
  });

  it("lets exactly 2 of 5 concurrent generations through with 18 used", async () => {
    await addEvents(18, "success");
    const results = await Promise.all(Array.from({ length: 5 }, () => startGeneration(userId, meta)));
    expect(results.filter((r) => r.ok)).toHaveLength(2);
  });
});
