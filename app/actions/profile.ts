"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { withRls } from "@/db/client";
import * as drafts from "@/db/queries/drafts";
import * as profile from "@/db/queries/profile";
import { getUserSession } from "@/lib/auth/session";
import { fail, fromZodError, type ProfileResult } from "@/lib/profile/result";
import { contactSchema } from "@/lib/profile/schemas";

/** A text field from a form, or undefined when missing or not text. */
function text(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
}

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

// ---------------------------------------------------------------------------
// Contact details (User Story 1)
// ---------------------------------------------------------------------------

export type FormState = ProfileResult | null;

/**
 * Saves contact details. In setup ("inSetup" = "1") it then continues to the
 * experience step; on the profile page it refreshes and reports success.
 */
export async function saveContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const { accessToken } = await getUserSession();
  const parsed = contactSchema.safeParse({
    fullName: text(formData, "fullName"),
    preferredName: text(formData, "preferredName"),
    contactEmail: text(formData, "contactEmail"),
    phone: text(formData, "phone"),
    linkedinUrl: text(formData, "linkedinUrl"),
    githubUrl: text(formData, "githubUrl"),
    websiteUrl: text(formData, "websiteUrl"),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const inSetup = text(formData, "inSetup") === "1";

  try {
    await withRls(accessToken, (tx) => profile.saveContact(tx, parsed.data, { inSetup }));
  } catch (cause) {
    return unexpected("saveContact", cause);
  }
  // redirect() throws, so it stays outside the try (as in app/actions/auth.ts).
  if (inSetup) redirect("/setup/experience");
  refresh();
  return { ok: true };
}
