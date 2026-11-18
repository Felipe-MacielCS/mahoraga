import "server-only";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { TAILOR_LIMITS } from "@/lib/resume/constants";
import {
  type Fingerprints,
  fingerprintsSchema,
  type MatchReport,
  matchReportSchema,
  type ResumeContent,
  resumeContentSchema,
} from "@/lib/resume/stored-schema";
import { adminDb, type Tx } from "../client";
import { tailoredResumes } from "../schema";

// Tailored resumes (data-model.md). Reads and deletes run in the caller's
// withRls transaction, so RLS limits them to the signed-in user. Inserts and
// updates use adminDb (users have no write policy, research.md §R7) and take
// the user id as an argument, which must come from getUserSession().

export type ResumeRow = {
  id: string;
  status: "unsaved" | "saved";
  company: string | null;
  jobTitle: string | null;
  suggestedCompany: string | null;
  suggestedJobTitle: string | null;
  jobDescription: string;
  content: ResumeContent;
  report: MatchReport;
  fingerprints: Fingerprints;
  regeneratesId: string | null;
  promptVersion: string;
  model: string;
  createdAt: Date;
  /** Feature 004: the found job this resume was made for (a snapshot), or null. */
  sourceJob: SourceJob | null;
};

/** Feature 004 (research.md §R8): title, company, posting link and source of a found job. */
export type SourceJob = { title: string; company: string; url: string; source: string };

function sourceJobOf(raw: { sourceJobTitle: string | null; sourceJobCompany: string | null; sourceJobUrl: string | null; sourceName: string | null }): SourceJob | null {
  if (!raw.sourceJobTitle || !raw.sourceJobCompany || !raw.sourceJobUrl || !raw.sourceName) return null;
  return { title: raw.sourceJobTitle, company: raw.sourceJobCompany, url: raw.sourceJobUrl, source: raw.sourceName };
}

const sourceJobColumns = (job: SourceJob | null) => ({
  sourceJobTitle: job?.title ?? null,
  sourceJobCompany: job?.company ?? null,
  sourceJobUrl: job?.url ?? null,
  sourceName: job?.source ?? null,
});

type RawRow = typeof tailoredResumes.$inferSelect;

/** Parses the jsonb columns (Principle III); a row that doesn't parse is a bug, not user input. */
function toRow(raw: RawRow): ResumeRow {
  return {
    id: raw.id,
    status: raw.status === "saved" ? "saved" : "unsaved",
    company: raw.company,
    jobTitle: raw.jobTitle,
    suggestedCompany: raw.suggestedCompany,
    suggestedJobTitle: raw.suggestedJobTitle,
    jobDescription: raw.jobDescription,
    content: resumeContentSchema.parse(raw.content),
    report: matchReportSchema.parse(raw.report),
    fingerprints: fingerprintsSchema.parse(raw.fingerprints),
    regeneratesId: raw.regeneratesId,
    promptVersion: raw.promptVersion,
    model: raw.model,
    createdAt: raw.createdAt,
    sourceJob: sourceJobOf(raw),
  };
}

const isUuid = (value: string) => z.uuid().safeParse(value).success;

export async function getLatestUnsaved(tx: Tx): Promise<ResumeRow | null> {
  const [raw] = await tx.select().from(tailoredResumes).where(eq(tailoredResumes.status, "unsaved")).limit(1);
  return raw ? toRow(raw) : null;
}

/** A resume of the signed-in user by id, or null when it doesn't exist or isn't theirs (FR-035). */
export async function getResume(tx: Tx, id: string): Promise<ResumeRow | null> {
  if (!isUuid(id)) return null;
  const [raw] = await tx.select().from(tailoredResumes).where(eq(tailoredResumes.id, id)).limit(1);
  return raw ? toRow(raw) : null;
}

export type SavedResumeCard = { id: string; company: string; jobTitle: string; createdAt: Date; fingerprints: Fingerprints };

/**
 * One page of saved resumes, newest first, with only what the grid shows
 * (no resume text or job description), plus the total for the page links.
 * Uses tailored_resumes_user_created_idx.
 */
export async function listSavedPage(
  tx: Tx,
  requestedPage: number,
  pageSize: number,
): Promise<{ items: SavedResumeCard[]; total: number; page: number; pages: number }> {
  const [{ total }] = await tx.select({ total: count() }).from(tailoredResumes).where(eq(tailoredResumes.status, "saved"));
  // A page past the end (e.g. after deleting the last resume on it) shows the last page.
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), pages);
  const rows = await tx
    .select({
      id: tailoredResumes.id,
      company: tailoredResumes.company,
      jobTitle: tailoredResumes.jobTitle,
      createdAt: tailoredResumes.createdAt,
      fingerprints: tailoredResumes.fingerprints,
    })
    .from(tailoredResumes)
    .where(eq(tailoredResumes.status, "saved"))
    .orderBy(desc(tailoredResumes.createdAt), desc(tailoredResumes.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return {
    total,
    page,
    pages,
    items: rows.map((row) => ({
      id: row.id,
      company: row.company ?? "",
      jobTitle: row.jobTitle ?? "",
      createdAt: row.createdAt,
      fingerprints: fingerprintsSchema.parse(row.fingerprints),
    })),
  };
}

/** Saved resumes, newest first (FR-030). */
export async function listSaved(tx: Tx): Promise<ResumeRow[]> {
  const rows = await tx
    .select()
    .from(tailoredResumes)
    .where(eq(tailoredResumes.status, "saved"))
    .orderBy(desc(tailoredResumes.createdAt));
  return rows.map(toRow);
}

/** Deletes one of the signed-in user's resumes (delete policy). False when there was nothing to delete. */
export async function deleteResume(tx: Tx, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const deleted = await tx.delete(tailoredResumes).where(eq(tailoredResumes.id, id)).returning({ id: tailoredResumes.id });
  return deleted.length > 0;
}

export type NewResume = {
  jobDescription: string;
  suggestedCompany: string | null;
  suggestedJobTitle: string | null;
  content: ResumeContent;
  report: MatchReport;
  fingerprints: Fingerprints;
  regeneratesId: string | null;
  promptVersion: string;
  model: string;
  sourceJob?: SourceJob | null;
};

/** Replaces the user's unsaved resume with a new one (FR-004a). Returns its id. */
export async function upsertUnsaved(userId: string, resume: NewResume): Promise<string> {
  const { sourceJob, ...rest } = resume;
  return adminDb.transaction(async (tx) => {
    await tx.delete(tailoredResumes).where(and(eq(tailoredResumes.userId, userId), eq(tailoredResumes.status, "unsaved")));
    const [row] = await tx
      .insert(tailoredResumes)
      .values({ userId, status: "unsaved", ...rest, ...sourceJobColumns(sourceJob ?? null) })
      .returning({ id: tailoredResumes.id });
    return row.id;
  });
}

export type SaveOutcome = { ok: true; id: string } | { ok: false; code: "NOT_FOUND" | "SAVED_LIMIT" };

/**
 * Saves the user's unsaved resume (FR-028). A regeneration replaces the saved
 * resume it regenerates, keeping its id, company and job title (FR-031b).
 * Saving a resume that is already saved returns it unchanged ("Two tabs").
 */
export async function saveUnsaved(
  userId: string,
  id: string,
  names: { company: string; jobTitle: string },
  limit: number = TAILOR_LIMITS.savedResumes,
): Promise<SaveOutcome> {
  if (!isUuid(id)) return { ok: false, code: "NOT_FOUND" };
  return adminDb.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}::text, 1))`);
    const [row] = await tx
      .select()
      .from(tailoredResumes)
      .where(and(eq(tailoredResumes.id, id), eq(tailoredResumes.userId, userId)));
    if (!row) return { ok: false, code: "NOT_FOUND" };
    if (row.status === "saved") return { ok: true, id: row.id };

    const now = new Date();
    if (row.regeneratesId) {
      const replaced = await tx
        .update(tailoredResumes)
        .set({
          jobDescription: row.jobDescription,
          content: row.content,
          report: row.report,
          fingerprints: row.fingerprints,
          promptVersion: row.promptVersion,
          model: row.model,
          createdAt: row.createdAt,
          // Feature 004: the regeneration's found job (kept from the resume it regenerates).
          ...sourceJobColumns(sourceJobOf(row)),
          updatedAt: now,
        })
        .where(
          and(
            eq(tailoredResumes.id, row.regeneratesId),
            eq(tailoredResumes.userId, userId),
            eq(tailoredResumes.status, "saved"),
          ),
        )
        .returning({ id: tailoredResumes.id });
      if (replaced.length > 0) {
        await tx.delete(tailoredResumes).where(eq(tailoredResumes.id, row.id));
        return { ok: true, id: replaced[0].id };
      }
      // The resume it regenerated was deleted meanwhile: save it as a new one.
    }

    const [{ saved }] = await tx
      .select({ saved: count() })
      .from(tailoredResumes)
      .where(and(eq(tailoredResumes.userId, userId), eq(tailoredResumes.status, "saved")));
    if (saved >= limit) return { ok: false, code: "SAVED_LIMIT" };

    await tx
      .update(tailoredResumes)
      .set({ status: "saved", company: names.company, jobTitle: names.jobTitle, regeneratesId: null, savedAt: now, updatedAt: now })
      .where(eq(tailoredResumes.id, row.id));
    return { ok: true, id: row.id };
  });
}

/** Changes a saved resume's company and job title only (US4-4). */
export async function renameSaved(userId: string, id: string, names: { company: string; jobTitle: string }): Promise<boolean> {
  if (!isUuid(id)) return false;
  const updated = await adminDb
    .update(tailoredResumes)
    .set({ company: names.company, jobTitle: names.jobTitle, updatedAt: new Date() })
    .where(and(eq(tailoredResumes.id, id), eq(tailoredResumes.userId, userId), eq(tailoredResumes.status, "saved")))
    .returning({ id: tailoredResumes.id });
  return updated.length > 0;
}
