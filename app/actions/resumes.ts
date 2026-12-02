"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withRls } from "@/db/client";
import * as drafts from "@/db/queries/drafts";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import * as resumes from "@/db/queries/resumes";
import { getUserSession } from "@/lib/auth/session";
import { TAILOR_DRAFT_KEY, TAILOR_LIMITS } from "@/lib/resume/constants";
import { isOutOfDate } from "@/lib/resume/fingerprint";
import { generateResumeFor } from "@/lib/resume/generate.server";
import { fail, fromZodError, type ResumeResult } from "@/lib/resume/result";

// Server Actions for resume tailoring (specs/003-resume-tailoring/contracts/resume-actions.md).
// Each one resolves the user from the session (never from the browser) and
// parses its input with Zod. Reads run under RLS; resume and event writes go
// through the named adminDb functions with the session's user id (research.md §R7).

export type ResumeFormState = ResumeResult<{ id: string }> | null;

/** Logs the failure without any user data and returns UNKNOWN. */
function unexpected(action: string, cause: unknown): ResumeResult<never> {
  console.error(`resume action ${action} failed`, cause instanceof Error ? cause.name : typeof cause);
  return fail("UNKNOWN");
}

const jobDescriptionSchema = z.object({
  jobDescription: z
    .string({ error: "REQUIRED" })
    .trim()
    .min(1, { error: "REQUIRED" })
    .min(TAILOR_LIMITS.jobDescriptionMin, { error: "TOO_SHORT" })
    .max(TAILOR_LIMITS.jobDescriptionMax, { error: "TOO_LONG" }),
});

/**
 * Generates a resume from a pasted job description (User Story 1). The text
 * is saved as the `tailor` draft first, so a failed or abandoned generation
 * never loses it (FR-004); the draft is deleted only on success.
 */
export async function generateResume(_prev: ResumeFormState, formData: FormData): Promise<ResumeFormState> {
  const { user, accessToken } = await getUserSession();
  const raw = formData.get("jobDescription");
  const text = typeof raw === "string" ? raw : "";

  const parsed = jobDescriptionSchema.safeParse({ jobDescription: text });
  if (!parsed.success) {
    const failure = fromZodError(parsed.error);
    return failure.code === "TOO_SHORT" ? { ...failure, max: undefined } : failure;
  }

  try {
    await withRls(accessToken, (tx) => drafts.saveDraft(tx, TAILOR_DRAFT_KEY, { jobDescription: text }));
    // Stored as pasted (the checks above ran on the trimmed text), so the form shows it back unchanged.
    const result = await generateResumeFor(user, accessToken, text);
    if (result.ok) {
      await withRls(accessToken, (tx) => drafts.discardDraft(tx, TAILOR_DRAFT_KEY));
      refresh();
    }
    return result.ok ? { ok: true, data: result.data } : result;
  } catch (cause) {
    return unexpected("generateResume", cause);
  }
}

// ---------------------------------------------------------------------------
// Saved resumes (User Story 4)
// ---------------------------------------------------------------------------

const namesSchema = z.object({
  company: z
    .string({ error: "REQUIRED" })
    .trim()
    .min(1, { error: "REQUIRED" })
    .max(TAILOR_LIMITS.companyMax, { error: "TOO_LONG" }),
  jobTitle: z
    .string({ error: "REQUIRED" })
    .trim()
    .min(1, { error: "REQUIRED" })
    .max(TAILOR_LIMITS.jobTitleMax, { error: "TOO_LONG" }),
});

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

/**
 * Saves the unsaved resume under a company and job title (FR-028), or, for a
 * regeneration, replaces the saved resume it regenerates (FR-031b). An
 * out-of-date resume can't be saved: it would fail every download.
 */
export async function saveResume(_prev: ResumeFormState, formData: FormData): Promise<ResumeFormState> {
  const { user, accessToken } = await getUserSession();
  const id = text(formData, "id") ?? "";
  const names = namesSchema.safeParse({ company: text(formData, "company"), jobTitle: text(formData, "jobTitle") });
  if (!names.success) return fromZodError(names.error);

  let savedId: string;
  try {
    const { resume, profile } = await withRls(accessToken, async (tx) => ({
      resume: await resumes.getResume(tx, id),
      profile: await loadProfileForResume(tx),
    }));
    if (!resume) return fail("NOT_FOUND");
    if (isOutOfDate(resume.fingerprints, profile)) return fail("OUT_OF_DATE");
    const saved = await resumes.saveUnsaved(user.id, id, names.data);
    if (!saved.ok) return fail(saved.code);
    savedId = saved.id;
  } catch (cause) {
    return unexpected("saveResume", cause);
  }
  redirect(`/resumes/${savedId}`);
}

/** Changes a saved resume's company and job title only (US4-4). */
export async function renameResume(_prev: ResumeFormState, formData: FormData): Promise<ResumeFormState> {
  const { user } = await getUserSession();
  const names = namesSchema.safeParse({ company: text(formData, "company"), jobTitle: text(formData, "jobTitle") });
  if (!names.success) return fromZodError(names.error);
  try {
    if (!(await resumes.renameSaved(user.id, text(formData, "id") ?? "", names.data))) return fail("NOT_FOUND");
  } catch (cause) {
    return unexpected("renameResume", cause);
  }
  refresh();
  return { ok: true };
}

/** Generates a new version of a saved resume from its saved job description (FR-031b). */
export async function regenerateResume(_prev: ResumeFormState, formData: FormData): Promise<ResumeFormState> {
  const { user, accessToken } = await getUserSession();
  const id = text(formData, "id") ?? "";
  try {
    const saved = await withRls(accessToken, (tx) => resumes.getResume(tx, id));
    if (!saved || saved.status !== "saved") return fail("NOT_FOUND");
    // Feature 004: a resume made from a found job keeps that job through regeneration.
    const result = await generateResumeFor(user, accessToken, saved.jobDescription, { regeneratesId: saved.id, sourceJob: saved.sourceJob });
    if (result.ok) refresh();
    return result.ok ? { ok: true, data: result.data } : result;
  } catch (cause) {
    return unexpected("regenerateResume", cause);
  }
}

/** Throws away a regeneration that wasn't saved. */
export async function discardRegeneration(id: string): Promise<ResumeResult> {
  const { accessToken } = await getUserSession();
  try {
    const removed = await withRls(accessToken, async (tx) => {
      const resume = await resumes.getResume(tx, id);
      return resume?.status === "unsaved" ? resumes.deleteResume(tx, id) : false;
    });
    if (!removed) return fail("NOT_FOUND");
  } catch (cause) {
    return unexpected("discardRegeneration", cause);
  }
  refresh();
  return { ok: true };
}

/** Deletes one of the user's resumes (US4-5), after the confirm panel. */
export async function deleteResume(id: string): Promise<ResumeResult> {
  const { accessToken } = await getUserSession();
  try {
    if (!(await withRls(accessToken, (tx) => resumes.deleteResume(tx, id)))) return fail("NOT_FOUND");
  } catch (cause) {
    return unexpected("deleteResume", cause);
  }
  return { ok: true };
}
