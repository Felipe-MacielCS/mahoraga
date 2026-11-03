"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { withRls } from "@/db/client";
import { z } from "zod";
import type { Tx } from "@/db/client";
import * as drafts from "@/db/queries/drafts";
import * as entries from "@/db/queries/entries";
import * as profile from "@/db/queries/profile";
import * as skills from "@/db/queries/skills";
import * as transcript from "@/db/queries/transcript";
import { markProfileSetupComplete } from "@/db/queries/users";
import { getUserSession } from "@/lib/auth/session";
import { fail, fromZodError, type ProfileResult } from "@/lib/profile/result";
import {
  confirmCoursesSchema,
  contactSchema,
  courseSchema,
  educationSchema,
  ENTRY_KINDS,
  experienceSchema,
  projectSchema,
  skillSchema,
} from "@/lib/profile/schemas";

/** A text field from a form, or undefined when missing or not text. */
function text(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
}

/** Every text value sent under one name, in order. */
function texts(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((value): value is string => typeof value === "string");
}

/** Accomplishment rows, sent as parallel `accomplishmentId` / `accomplishmentText` fields. */
function accomplishmentRows(formData: FormData) {
  const ids = texts(formData, "accomplishmentId");
  return texts(formData, "accomplishmentText").map((rowText, index) => ({ id: ids[index] ?? "", text: rowText }));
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

/** Thrown inside a transaction to roll it back when a query refuses the write. */
class Refused {
  constructor(readonly result: ProfileResult<never>) {}
}

/** True for a Postgres unique violation, however the driver wraps it. */
function isUniqueViolation(cause: unknown): boolean {
  for (let error = cause; error && typeof error === "object"; error = (error as { cause?: unknown }).cause) {
    if ((error as { code?: unknown }).code === "23505") return true;
  }
  return false;
}

/**
 * Runs a write for the signed-in user in one withRls transaction. A refused
 * write rolls back everything it did; a successful one refreshes the page.
 */
async function write<T>(action: string, accessToken: string, run: (tx: Tx) => Promise<ProfileResult<T>>): Promise<ProfileResult<T>> {
  let result: ProfileResult<T>;
  try {
    result = await withRls(accessToken, async (tx) => {
      const outcome = await run(tx);
      if (!outcome.ok) throw new Refused(outcome);
      return outcome;
    });
  } catch (cause) {
    if (cause instanceof Refused) return cause.result;
    // A skill renamed or added in a race with another tab (FR-019a).
    if ((action === "addSkill" || action === "updateSkill") && isUniqueViolation(cause)) return fail("DUPLICATE_SKILL", "name");
    return unexpected(action, cause) as ProfileResult<T>;
  }
  refresh();
  return result;
}

/** Reads for the signed-in user (no refresh). */
async function read<T>(action: string, run: (tx: Tx) => Promise<ProfileResult<T>>): Promise<ProfileResult<T>> {
  const { accessToken } = await getUserSession();
  try {
    return await withRls(accessToken, run);
  } catch (cause) {
    return unexpected(action, cause) as ProfileResult<T>;
  }
}

const entryKind = z.enum(ENTRY_KINDS);
const orderedKind = z.enum(["project", "skill"]);
const entryId = z.uuid();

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

// ---------------------------------------------------------------------------
// Setup progress (User Story 2)
// ---------------------------------------------------------------------------

/**
 * Leaves a setup step with Next (`skipped` false) or Skip (true). Bound to
 * the step and choice by the step footer. From transcript it marks setup
 * complete and goes to the dashboard; otherwise it goes to the next step.
 */
// The form state and data that useActionState passes are not used: the step
// and the choice come from bind(), and the user from the session.
export async function advanceSetup(from: string, skipped: boolean): Promise<FormState> {
  const { user, accessToken } = await getUserSession();
  let next: string | null;
  try {
    const result = await withRls(accessToken, (tx) => profile.advanceSetupProgress(tx, from, skipped === true));
    if (!result.ok) return result;
    next = result.data?.next ?? null;
    if (next === null) await markProfileSetupComplete(user.id);
  } catch (cause) {
    return unexpected("advanceSetup", cause);
  }
  redirect(next === null ? "/dashboard" : `/setup/${next}`);
}

// ---------------------------------------------------------------------------
// Entries: experience (US3), education (US4), projects (US5), courses (US7).
// Each save returns the entry's ID, so a new entry's page can switch to it.
// ---------------------------------------------------------------------------

export type EntryFormState = ProfileResult<{ id: string }> | null;

export async function saveExperience(_prev: EntryFormState, formData: FormData): Promise<EntryFormState> {
  const { accessToken } = await getUserSession();
  const parsed = experienceSchema.safeParse({
    id: text(formData, "id"),
    title: text(formData, "title"),
    organization: text(formData, "organization"),
    roleType: text(formData, "roleType"),
    startMonth: text(formData, "startMonth"),
    endMonth: text(formData, "endMonth"),
    isCurrent: text(formData, "isCurrent") === "on",
    accomplishments: accomplishmentRows(formData),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  return write("saveExperience", accessToken, (tx) => entries.saveExperience(tx, parsed.data));
}

export async function saveEducation(_prev: EntryFormState, formData: FormData): Promise<EntryFormState> {
  const { accessToken } = await getUserSession();
  const parsed = educationSchema.safeParse({
    id: text(formData, "id"),
    school: text(formData, "school"),
    credential: text(formData, "credential"),
    fieldOfStudy: text(formData, "fieldOfStudy"),
    startMonth: text(formData, "startMonth"),
    endMonth: text(formData, "endMonth"),
    gpa: text(formData, "gpa"),
    gpaScale: text(formData, "gpaScale"),
    honors: text(formData, "honors"),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  return write("saveEducation", accessToken, (tx) => entries.saveEducation(tx, parsed.data));
}

export async function saveProject(_prev: EntryFormState, formData: FormData): Promise<EntryFormState> {
  const { accessToken } = await getUserSession();
  const parsed = projectSchema.safeParse({
    id: text(formData, "id"),
    name: text(formData, "name"),
    role: text(formData, "role"),
    startMonth: text(formData, "startMonth"),
    endMonth: text(formData, "endMonth"),
    url: text(formData, "url"),
    skills: texts(formData, "skills"),
    accomplishments: accomplishmentRows(formData),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  return write("saveProject", accessToken, (tx) => entries.saveProject(tx, parsed.data));
}

export async function saveCourse(_prev: EntryFormState, formData: FormData): Promise<EntryFormState> {
  const { accessToken } = await getUserSession();
  const parsed = courseSchema.safeParse({
    id: text(formData, "id"),
    educationId: text(formData, "educationId"),
    code: text(formData, "code"),
    title: text(formData, "title"),
    term: text(formData, "term"),
    grade: text(formData, "grade"),
    credits: text(formData, "credits"),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  return write("saveCourse", accessToken, (tx) => transcript.saveCourse(tx, parsed.data));
}

/** Deletes an entry after the user confirmed (FR-015). */
export async function deleteEntry(kind: string, id: string, confirmed: boolean): Promise<ProfileResult> {
  const { accessToken } = await getUserSession();
  const parsedKind = entryKind.safeParse(kind);
  if (!parsedKind.success || !entryId.safeParse(id).success || confirmed !== true) return fail("NOT_FOUND");
  return write("deleteEntry", accessToken, (tx) => entries.deleteEntry(tx, parsedKind.data, id));
}

/** What a deletion also removes: an education entry's course count (FR-015). */
export async function entryDeletionImpact(kind: string, id: string): Promise<ProfileResult<{ courses: number }>> {
  const parsedKind = entryKind.safeParse(kind);
  if (!parsedKind.success || !entryId.safeParse(id).success) return fail("NOT_FOUND");
  return read("entryDeletionImpact", (tx) => entries.entryDeletionImpact(tx, parsedKind.data, id));
}

// ---------------------------------------------------------------------------
// Ordering: projects (US5) and skills (US6), FR-019h
// ---------------------------------------------------------------------------

export async function moveEntry(kind: string, id: string, direction: string): Promise<ProfileResult> {
  const { accessToken } = await getUserSession();
  const parsedKind = orderedKind.safeParse(kind);
  if (!parsedKind.success || !entryId.safeParse(id).success || (direction !== "up" && direction !== "down")) {
    return fail("NOT_FOUND");
  }
  return write("moveEntry", accessToken, (tx) => entries.moveEntry(tx, parsedKind.data, id, direction));
}

export async function reorder(kind: string, orderedIds: string[]): Promise<ProfileResult> {
  const { accessToken } = await getUserSession();
  const parsedKind = orderedKind.safeParse(kind);
  const parsedIds = z.array(entryId).max(500).safeParse(orderedIds);
  if (!parsedKind.success || !parsedIds.success) return fail("NOT_FOUND");
  return write("reorder", accessToken, (tx) => entries.reorder(tx, parsedKind.data, parsedIds.data));
}

// ---------------------------------------------------------------------------
// Skills (User Story 6). Saved immediately, so there is no draft (research.md §R3).
// ---------------------------------------------------------------------------

function parseSkill(formData: FormData) {
  return skillSchema.safeParse({ name: text(formData, "name"), category: text(formData, "category") });
}

export async function addSkill(_prev: EntryFormState, formData: FormData): Promise<EntryFormState> {
  const { accessToken } = await getUserSession();
  const parsed = parseSkill(formData);
  if (!parsed.success) return fromZodError(parsed.error);
  return write("addSkill", accessToken, (tx) => skills.addSkill(tx, parsed.data));
}

export async function updateSkill(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { accessToken } = await getUserSession();
  if (!entryId.safeParse(id).success) return fail("NOT_FOUND");
  const parsed = parseSkill(formData);
  if (!parsed.success) return fromZodError(parsed.error);
  return write("updateSkill", accessToken, (tx) => skills.updateSkill(tx, id, parsed.data));
}

export async function skillDeletionImpact(id: string): Promise<ProfileResult<{ projects: { id: string; name: string }[] }>> {
  if (!entryId.safeParse(id).success) return fail("NOT_FOUND");
  return read("skillDeletionImpact", (tx) => skills.skillDeletionImpact(tx, id));
}

export async function deleteSkill(id: string, confirmed: boolean): Promise<ProfileResult> {
  const { accessToken } = await getUserSession();
  if (!entryId.safeParse(id).success || confirmed !== true) return fail("NOT_FOUND");
  return write("deleteSkill", accessToken, (tx) => skills.deleteSkill(tx, id));
}

// ---------------------------------------------------------------------------
// Transcript import (User Story 7): the reviewed rows, all or nothing (FR-019d)
// ---------------------------------------------------------------------------

export async function confirmImportedCourses(educationId: string, courses: unknown): Promise<ProfileResult<{ added: number }>> {
  const { accessToken } = await getUserSession();
  const parsed = confirmCoursesSchema.safeParse({ educationId, courses });
  if (!parsed.success) return fromZodError(parsed.error);
  return write("confirmImportedCourses", accessToken, (tx) =>
    transcript.addConfirmedCourses(tx, parsed.data.educationId, parsed.data.courses),
  );
}
