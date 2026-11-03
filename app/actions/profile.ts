"use server";

import { withRls } from "@/db/client";
import * as drafts from "@/db/queries/drafts";
import { getUserSession } from "@/lib/auth/session";
import { fail, type ProfileResult } from "@/lib/profile/result";

// Server Actions for the profile (specs/002-user-profile/contracts/profile-actions.md).
// Each one resolves the user from the session (never from the browser), parses
// its input with Zod, and runs every query inside one withRls transaction, so
// row level security applies. Sections are added per user story.

/** Logs the failure without any user data and returns UNKNOWN. */
function unexpected(action: string, cause: unknown): ProfileResult {
  console.error(`profile action ${action} failed`, cause instanceof Error ? cause.name : typeof cause);
  return fail("UNKNOWN");
}

// ---------------------------------------------------------------------------
// Drafts (FR-012c). No refresh(): saving a draft doesn't change the page.
// ---------------------------------------------------------------------------

export async function saveDraft(formKey: string, values: unknown): Promise<ProfileResult> {
  const { accessToken } = await getUserSession();
  try {
    return await withRls(accessToken, (tx) => drafts.saveDraft(tx, formKey, values));
  } catch (cause) {
    return unexpected("saveDraft", cause);
  }
}

export async function discardDraft(formKey: string): Promise<ProfileResult> {
  const { accessToken } = await getUserSession();
  try {
    await withRls(accessToken, (tx) => drafts.discardDraft(tx, formKey));
    return { ok: true };
  } catch (cause) {
    return unexpected("discardDraft", cause);
  }
}
