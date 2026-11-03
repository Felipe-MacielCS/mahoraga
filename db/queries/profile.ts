import "server-only";
import { sql } from "drizzle-orm";
import { fail, ok, type ProfileResult } from "@/lib/profile/result";
import type { ContactInput } from "@/lib/profile/schemas";
import { advance, canVisit, isStep, nextStep, type SetupProgress, type StepName } from "@/lib/profile/setup-steps";
import type { Tx } from "../client";
import { profiles } from "../schema";
import { discardDraft } from "./drafts";

// The user's profile row: contact details and setup progress
// (data-model.md "profiles"). Runs in the caller's withRls transaction, so RLS
// limits every query to the signed-in user's own row.

export type Profile = typeof profiles.$inferSelect;

/** The signed-in user's profile, or null before contact details are first saved. */
export async function getProfile(tx: Tx): Promise<Profile | null> {
  const [row] = await tx.select().from(profiles);
  return row ?? null;
}

/**
 * Saves contact details (US1). The first save creates the row. In setup, saving
 * from the contact step moves progress on to experience, never backwards.
 * Deletes the contact draft in the same transaction (research.md §R3).
 */
export async function saveContact(tx: Tx, contact: ContactInput, { inSetup }: { inSetup: boolean }): Promise<void> {
  const now = new Date();
  await tx
    .insert(profiles)
    .values({ ...contact, setupStep: inSetup ? "experience" : "contact", updatedAt: now })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: {
        ...contact,
        updatedAt: now,
        ...(inSetup ? { setupStep: sql`case when ${profiles.setupStep} = 'contact' then 'experience' else ${profiles.setupStep} end` } : {}),
      },
    });
  await discardDraft(tx, "contact");
}

/** Stores setup progress as given (the caller applies the rules in setup-steps.ts). */
export async function setSetupProgress(tx: Tx, { setupStep, skippedSteps }: SetupProgress): Promise<void> {
  await tx.update(profiles).set({ setupStep, skippedSteps, updatedAt: new Date() });
}

/**
 * Leaves setup step `from` with Next or Skip (contracts/profile-actions.md
 * "advanceSetup") and returns the step to go to, or null after the last one.
 * NOT_FOUND when contact details aren't saved yet, `from` isn't a step that can
 * be left this way (contact, unknown), or it hasn't been reached.
 */
export async function advanceSetupProgress(
  tx: Tx,
  from: string,
  skipped: boolean,
): Promise<ProfileResult<{ next: StepName | null }>> {
  if (!isStep(from) || from === "contact") return fail("NOT_FOUND");
  const current = await getProfile(tx);
  if (!current || !canVisit(from, current.setupStep)) return fail("NOT_FOUND");
  await setSetupProgress(tx, advance(current, from, skipped));
  return ok({ next: nextStep(from) });
}
