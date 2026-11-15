import type { JobSourceId } from "./constants";

// Duplicate postings across sources (FR-008, research.md §R4): the same
// company, title and location, ignoring case, punctuation and spacing. The
// first source wins in this order: company boards first, since they link
// straight to the employer.

export const SOURCE_PRIORITY: readonly JobSourceId[] = ["greenhouse", "lever", "arbeitnow", "remoteok"];

const squeeze = (value: string | null) =>
  (value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function dedupeKey(posting: { company: string; title: string; location: string | null }): string {
  return `${squeeze(posting.company)}|${squeeze(posting.title)}|${squeeze(posting.location)}`;
}

/** One posting per key, the highest-priority source winning; survivors keep their order. */
export function dedupe<T extends { source: JobSourceId; dedupeKey: string }>(postings: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const posting of postings) {
    const current = best.get(posting.dedupeKey);
    if (!current || SOURCE_PRIORITY.indexOf(posting.source) < SOURCE_PRIORITY.indexOf(current.source)) {
      best.set(posting.dedupeKey, posting);
    }
  }
  const winners = new Set(best.values());
  return postings.filter((posting) => winners.has(posting));
}
