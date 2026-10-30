import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { adminDb } from "@/db/client";
import { authRateLimits } from "@/db/schema";
import { clearRateLimit, hitRateLimit } from "@/lib/auth/rate-limit";

const key = `signin:rate-limit-${Date.now()}@example.test`;

afterEach(async () => {
  await clearRateLimit(key);
});

describe("hitRateLimit (FR-008, FR-015)", () => {
  it("allows 5 calls per window and refuses the 6th", async () => {
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await hitRateLimit(key, 5, 900));
    expect(results).toEqual([true, true, true, true, true, false]);
  });

  it("starts a fresh window once the old one has passed", async () => {
    for (let i = 0; i < 6; i++) await hitRateLimit(key, 5, 900);
    await adminDb
      .update(authRateLimits)
      .set({ windowStart: new Date(Date.now() - 16 * 60_000) })
      .where(eq(authRateLimits.key, key));

    expect(await hitRateLimit(key, 5, 900)).toBe(true);
    const [row] = await adminDb.select().from(authRateLimits).where(eq(authRateLimits.key, key));
    expect(row.count).toBe(1);
  });

  it("is reset by clearRateLimit", async () => {
    for (let i = 0; i < 6; i++) await hitRateLimit(key, 5, 900);
    await clearRateLimit(key);
    expect(await hitRateLimit(key, 5, 900)).toBe(true);
  });
});
