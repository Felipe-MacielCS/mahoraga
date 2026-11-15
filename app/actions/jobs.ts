"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withRls } from "@/db/client";
import { getFoundJob, upsertPreferences } from "@/db/queries/jobs";
import { getUserSession } from "@/lib/auth/session";
import { jobFail, type JobFailure, type JobResult } from "@/lib/jobs/result";
import { type Preferences, preferencesSchema } from "@/lib/jobs/schemas";
import { runSearch, type SearchDone } from "@/lib/jobs/search.server";
import { TAILOR_LIMITS } from "@/lib/resume/constants";
import { generateResumeFor } from "@/lib/resume/generate.server";
import type { ResumeFailure } from "@/lib/resume/result";

// Server Actions for job matching (specs/004-job-matching/contracts/job-actions.md).
// Each one resolves the user from the session (never from the browser) and
// parses its input with Zod. Preferences are written under RLS; searches and
// found jobs only by the named adminDb functions in db/queries/jobs.ts.

export type PreferencesState = JobResult | null;
export type FindJobsState = JobResult<SearchDone> | null;
/** A job failure, or 003's failure passed through unchanged (FR-026). */
export type TailorState = { ok: false; job?: JobFailure; resume?: ResumeFailure } | null;

function unexpected(action: string, cause: unknown): JobFailure {
  console.error(`job action ${action} failed`, cause instanceof Error ? cause.name : typeof cause);
  return jobFail("UNKNOWN");
}

/** The preference fields of a form; undefined when the form has none. */
function readPreferences(formData: FormData): { ok: true; data: Preferences } | { ok: false; failure: JobFailure } | undefined {
  if (!formData.has("location")) return undefined;
  const parsed = preferencesSchema.safeParse({
    location: String(formData.get("location") ?? ""),
    includeRemote: formData.get("includeRemote") === "on",
    remoteOnly: formData.get("remoteOnly") === "on",
    roleKinds: formData.getAll("roleKinds").map(String),
  });
  if (parsed.success) return { ok: true, data: parsed.data };
  const fieldErrors: JobFailure["fieldErrors"] = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === "location" || field === "roleKinds") fieldErrors[field] ??= issue.message;
  }
  return { ok: false, failure: jobFail("INVALID_PREFERENCES", { fieldErrors }) };
}

/** Saves the user's search preferences (US4). */
export async function savePreferences(_prev: PreferencesState, formData: FormData): Promise<PreferencesState> {
  const { accessToken } = await getUserSession();
  const preferences = readPreferences(formData);
  if (!preferences) return jobFail("INVALID_PREFERENCES");
  if (!preferences.ok) return preferences.failure;
  try {
    await withRls(accessToken, (tx) => upsertPreferences(tx, preferences.data));
  } catch (cause) {
    return unexpected("savePreferences", cause);
  }
  refresh();
  return { ok: true, data: null };
}

/**
 * Runs a search (research.md §R7). The form's preferences are saved first,
 * so the search always uses what the user sees (FR-027, FR-028).
 */
export async function findJobs(_prev: FindJobsState, formData: FormData): Promise<FindJobsState> {
  const { user, accessToken } = await getUserSession();
  const preferences = readPreferences(formData);
  if (preferences && !preferences.ok) return preferences.failure;
  try {
    if (preferences) await withRls(accessToken, (tx) => upsertPreferences(tx, preferences.data));
    const result = await runSearch(user, accessToken);
    if (result.ok || result.code === "ALL_SOURCES_FAILED" || result.code === "DAILY_LIMIT") refresh();
    return result;
  } catch (cause) {
    return unexpected("findJobs", cause);
  }
}

/** Tailors a resume to one found job with feature 003's pipeline (US3, research.md §R8). */
export async function tailorFoundJob(_prev: TailorState, formData: FormData): Promise<TailorState> {
  const { user, accessToken } = await getUserSession();
  const jobId = z.uuid().safeParse(formData.get("jobId"));
  if (!jobId.success) return { ok: false, job: jobFail("NOT_FOUND") };

  try {
    const job = await withRls(accessToken, (tx) => getFoundJob(tx, jobId.data));
    if (!job) return { ok: false, job: jobFail("NOT_FOUND") };
    const length = job.description.trim().length;
    if (length < TAILOR_LIMITS.jobDescriptionMin) return { ok: false, job: jobFail("DESCRIPTION_UNUSABLE", { reason: "TOO_SHORT" }) };
    if (job.description.length > TAILOR_LIMITS.jobDescriptionMax) return { ok: false, job: jobFail("DESCRIPTION_UNUSABLE", { reason: "TOO_LONG" }) };

    const result = await generateResumeFor(user, accessToken, job.description, {
      sourceJob: { title: job.title, company: job.company, url: job.url, source: job.source },
    });
    if (!result.ok) return { ok: false, resume: result };
  } catch (cause) {
    return { ok: false, job: unexpected("tailorFoundJob", cause) };
  }
  redirect("/resumes/new");
}
