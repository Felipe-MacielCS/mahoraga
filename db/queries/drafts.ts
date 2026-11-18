import "server-only";
import { eq } from "drizzle-orm";
import { fail, fromZodError, ok, type ProfileResult } from "@/lib/profile/result";
import { type DraftValues, draftValuesSchema, type EntryKind, parseFormKey, tailorDraftSchema } from "@/lib/profile/schemas";
import type { Tx } from "../client";
import { profileDrafts } from "../schema";
import { entryTables } from "./entry-tables";

// Auto-saved form input (research.md §R3, data-model.md profile_drafts). Every
// function runs inside the caller's withRls transaction, so RLS limits it to
// the signed-in user's drafts; no user id is passed in.

/** Whether the entry a form key names exists for this user (RLS hides others'). */
async function ownsEntry(tx: Tx, kind: EntryKind, id: string): Promise<boolean> {
  const table = entryTables[kind];
  const rows = await tx.select({ id: table.id }).from(table).where(eq(table.id, id)).limit(1);
  return rows.length > 0;
}

/** The job description draft (feature 003) is one long field; every other form uses the lenient record. */
const schemaFor = (formKey: string) => (formKey === "tailor" ? tailorDraftSchema : draftValuesSchema);

/** The saved draft for a form, or null. */
export async function getDraft(tx: Tx, formKey: string): Promise<DraftValues | null> {
  const [row] = await tx.select({ data: profileDrafts.data }).from(profileDrafts).where(eq(profileDrafts.formKey, formKey));
  if (!row) return null;
  const parsed = schemaFor(formKey).safeParse(row.data);
  return parsed.success ? parsed.data : null;
}

/**
 * Saves what the user typed, without the field checks (FR-012c). A key naming
 * an entry the user doesn't have is NOT_FOUND, the same as a missing one (FR-025).
 */
export async function saveDraft(tx: Tx, formKey: string, values: unknown): Promise<ProfileResult> {
  const key = parseFormKey(formKey);
  if (!key) return fail("NOT_FOUND");
  if ("id" in key && key.id !== null && !(await ownsEntry(tx, key.kind, key.id))) return fail("NOT_FOUND");

  const parsed = schemaFor(formKey).safeParse(values);
  if (!parsed.success) return fromZodError(parsed.error);

  const now = new Date();
  await tx
    .insert(profileDrafts)
    .values({ formKey, data: parsed.data, updatedAt: now })
    .onConflictDoUpdate({ target: [profileDrafts.userId, profileDrafts.formKey], set: { data: parsed.data, updatedAt: now } });
  return ok();
}

/** "Discard changes": the form shows the saved values again. */
export async function discardDraft(tx: Tx, formKey: string): Promise<void> {
  await tx.delete(profileDrafts).where(eq(profileDrafts.formKey, formKey));
}

/** Removes the draft of an entry that was saved or deleted. */
export async function deleteDraftsForEntry(tx: Tx, kind: EntryKind, id: string): Promise<void> {
  await discardDraft(tx, `${kind}:${id}`);
}
