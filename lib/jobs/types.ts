import { JOB_LIMITS, type JobSourceId, type RoleKind, type SourceFailureCode } from "./constants";

// The source adapter interface (contracts/job-sources.md). Adapters never
// call fetch; they get a PoliteFetch (lib/jobs/fetch.server.ts).

export type FetchResult = { ok: true; body: string } | { ok: false; code: SourceFailureCode };

export type PoliteFetch = {
  get(url: string): Promise<FetchResult>;
};

/** One fetch unit: a company board, or the whole feed (token ""). */
export type Board = { token: string; company: string | null };

export type NormalizedPosting = {
  source: JobSourceId;
  board: string | null;
  externalId: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean;
  roleKind: RoleKind | null;
  postedAt: Date;
  url: string;
  description: string;
};

export type SourceResult =
  | { ok: true; postings: NormalizedPosting[]; dropped: number; hasMore?: boolean }
  | { ok: false; code: SourceFailureCode };

export type JobSource = {
  id: JobSourceId;
  kind: "company_board" | "remote_board";
  host: string;
  fetchBoard(board: Board, http: PoliteFetch, now: Date, page?: number): Promise<SourceResult>;
};

const DAY_MS = 86_400_000;

/** Cuts text over `max` characters at the last paragraph break before it (research.md §R4). */
export function cutAtParagraph(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const lastBreak = head.lastIndexOf("\n\n");
  return (lastBreak > max / 2 ? head.slice(0, lastBreak) : head).trimEnd();
}

const squeeze = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

function httpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && url.href.length <= JOB_LIMITS.urlMax ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Applies the field rules every posting must meet (contracts/job-sources.md),
 * or returns null so the adapter drops and counts it: title 1–300, company
 * 1–200, an https URL, posted within 30 days and at most 1 day in the future,
 * and a plain-text description of 1–20,000 characters.
 */
export function normalize(
  raw: Omit<NormalizedPosting, "postedAt" | "title" | "company" | "url" | "location"> & {
    title: string | null | undefined;
    company: string | null | undefined;
    location: string | null | undefined;
    url: string | null | undefined;
    postedAt: Date | null;
  },
  now: Date,
): NormalizedPosting | null {
  const title = squeeze(raw.title);
  const company = squeeze(raw.company);
  const location = squeeze(raw.location).slice(0, JOB_LIMITS.locationMax) || null;
  const url = httpsUrl(raw.url);
  const description = cutAtParagraph(raw.description.trim(), JOB_LIMITS.descriptionMax);
  const posted = raw.postedAt;
  if (!title || title.length > JOB_LIMITS.titleMax) return null;
  if (!company || company.length > JOB_LIMITS.companyMax) return null;
  if (!url || !description) return null;
  if (!posted || Number.isNaN(posted.getTime())) return null;
  const age = now.getTime() - posted.getTime();
  if (age > JOB_LIMITS.maxAgeDays * DAY_MS || age < -DAY_MS) return null;
  return { ...raw, title, company, location, url, description, postedAt: posted };
}

/** A date from seconds, milliseconds or an ISO string; null when it isn't one. */
export function toDate(value: unknown, unit: "s" | "ms" | "iso"): Date | null {
  if (unit === "iso") {
    if (typeof value !== "string") return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  return new Date(unit === "s" ? n * 1000 : n);
}

/** A posting as read from the shared cache. */
export type CachedPosting = NormalizedPosting & { id: string; dedupeKey: string };
