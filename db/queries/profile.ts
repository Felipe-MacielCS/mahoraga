import "server-only";
import { sql } from "drizzle-orm";
import type { ContactInput } from "@/lib/profile/schemas";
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
