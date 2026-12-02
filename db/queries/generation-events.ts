import "server-only";
import { dailyLimit } from "@/lib/env.server";
import { and, count, eq, gte, sql } from "drizzle-orm";
import {
  COUNTED_OUTCOMES,
  type GenerationOutcome,
  REJECTION_REASONS,
  type RejectionReason,
  TAILOR_LIMITS,
} from "@/lib/resume/constants";
import { adminDb, withRls } from "../client";
import { generationEvents } from "../schema";

// The daily limit and monitoring (research.md §R9, FR-005, FR-037). Events are
// written only here, with adminDb, and the user id must come from
// getUserSession(), never from the browser. Events hold counts and codes, never text.

const startOfUtcDay = sql`date_trunc('day', now() at time zone 'utc') at time zone 'utc'`;

/** Midnight UTC after now, as an ISO string: when the daily limit resets. */
export function nextUtcMidnight(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
}

type StartResult = { ok: true; eventId: string; remaining: number } | { ok: false; resetsAt: string };

/**
 * Counts today's generations and records a `started` event in one transaction,
 * under a per-user lock, so two tabs can't both pass the check. Over the
 * limit, it records a `daily_limit` event that doesn't count.
 */
export async function startGeneration(
  userId: string,
  meta: { promptVersion: string; model: string },
  limit: number = dailyLimit(TAILOR_LIMITS.generationsPerDay),
): Promise<StartResult> {
  return adminDb.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}::text, 0))`);
    const [{ used }] = await tx
      .select({ used: count() })
      .from(generationEvents)
      .where(
        and(
          eq(generationEvents.userId, userId),
          eq(generationEvents.countsTowardLimit, true),
          gte(generationEvents.startedAt, startOfUtcDay),
        ),
      );
    if (used >= limit) {
      await tx.insert(generationEvents).values({ userId, outcome: "daily_limit", countsTowardLimit: false, durationMs: 0, ...meta });
      return { ok: false, resetsAt: nextUtcMidnight() };
    }
    const [row] = await tx
      .insert(generationEvents)
      .values({ userId, outcome: "started", countsTowardLimit: true, ...meta })
      .returning({ id: generationEvents.id });
    return { ok: true, eventId: row.id, remaining: limit - used - 1 };
  });
}

export type FinishDetails = {
  outcome: Exclude<GenerationOutcome, "started" | "daily_limit">;
  durationMs: number;
  rejectedCount: number;
  reasonCounts: Partial<Record<RejectionReason, number>>;
  retried: boolean;
};

/** Records how a started generation ended. Failures that aren't the user's fault stop counting. */
export async function finishGeneration(eventId: string, userId: string, details: FinishDetails): Promise<void> {
  const reasonCounts = Object.fromEntries(
    Object.entries(details.reasonCounts).filter(
      ([code, n]) => (REJECTION_REASONS as readonly string[]).includes(code) && Number.isInteger(n) && (n ?? 0) > 0,
    ),
  );
  await adminDb
    .update(generationEvents)
    .set({
      outcome: details.outcome,
      countsTowardLimit: COUNTED_OUTCOMES.includes(details.outcome),
      durationMs: Math.max(0, Math.round(details.durationMs)),
      rejectedCount: details.rejectedCount,
      reasonCounts,
      retried: details.retried,
    })
    .where(and(eq(generationEvents.id, eventId), eq(generationEvents.userId, userId)));
}

/** How many generations the signed-in user has left today (read under RLS). */
export async function generationsLeftToday(accessToken: string, limit: number = dailyLimit(TAILOR_LIMITS.generationsPerDay)): Promise<number> {
  const [{ used }] = await withRls(accessToken, (tx) =>
    tx
      .select({ used: count() })
      .from(generationEvents)
      .where(and(eq(generationEvents.countsTowardLimit, true), gte(generationEvents.startedAt, startOfUtcDay))),
  );
  return Math.max(0, limit - used);
}
