import "server-only";
import { eq, sql } from "drizzle-orm";
import { adminDb } from "@/db/client";
import { authRateLimits } from "@/db/schema";

/**
 * Counts one attempt for `key` and reports whether it is still within `max`
 * per `windowSeconds`. A single upsert, so concurrent attempts can't slip past.
 * An expired window restarts at 1.
 */
export async function hitRateLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const expired = sql`${authRateLimits.windowStart} < now() - make_interval(secs => ${windowSeconds})`;
  const [row] = await adminDb
    .insert(authRateLimits)
    .values({ key, windowStart: sql`now()`, count: 1 })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${authRateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${authRateLimits.windowStart} end`,
      },
    })
    .returning({ count: authRateLimits.count });
  return row.count <= max;
}

export async function clearRateLimit(key: string): Promise<void> {
  await adminDb.delete(authRateLimits).where(eq(authRateLimits.key, key));
}
