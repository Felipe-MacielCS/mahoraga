import type { ResumeProfile } from "@/lib/resume/profile";
import { JOB_LIMITS, type RoleKind } from "./constants";
import { dedupe } from "./dedupe";
import type { CachedPosting } from "./types";

// Finding candidates in code (research.md §R5, FR-003, FR-017, FR-027,
// FR-028). Pure: the profile's own terms, the user's preferences and the
// cached postings in; scored candidates out, best first. The AI only judges
// what this returns.

export type MatchPreferences = {
  location: string | null;
  includeRemote: boolean;
  remoteOnly: boolean;
  roleKinds: RoleKind[];
};

export type Term = { text: string; weight: 2 | 3 };

export type Candidate = CachedPosting & { codeScore: number };

const DAY_MS = 86_400_000;
/** The raw score that maps to 100: about four skills in the text and one in the title. */
const SCORE_FULL = 20;

/** Words that say nothing about the field: seniority, role kind and filler. */
const GENERIC = new Set([
  "and", "the", "for", "with", "from", "into", "our", "you", "your",
  "intern", "interns", "internship", "assistant", "associate", "junior", "senior", "lead", "staff", "principal",
  "trainee", "student", "working", "part", "time", "full", "contract", "contractor", "temporary", "volunteer",
  "team", "member", "level", "entry", "new", "grad", "graduate", "bachelor", "master", "science", "arts",
]);

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

function titleWords(title: string): string[] {
  return normalize(title)
    .split(/[^a-z0-9+#]+/)
    .filter((word) => word.length >= 3 && !GENERIC.has(word));
}

/**
 * The search terms (FR-003): skill names (weight 3), words from experience
 * titles and the field of study (weight 2). Each term once, at its highest weight.
 */
export function buildTerms(profile: Pick<ResumeProfile, "skills" | "experience" | "education">): Term[] {
  const terms = new Map<string, 2 | 3>();
  for (const skill of profile.skills) {
    const text = normalize(skill.name);
    if (text) terms.set(text, 3);
  }
  const fieldWords = profile.education.flatMap((entry) =>
    entry.fieldOfStudy ? normalize(entry.fieldOfStudy).split(/[^a-z0-9+#]+/).filter((word) => word.length >= 3 && !["and", "the", "for", "with"].includes(word)) : [],
  );
  for (const word of [...profile.experience.flatMap((entry) => titleWords(entry.title)), ...fieldWords]) {
    if (!terms.has(word)) terms.set(word, 2);
  }
  return [...terms].map(([text, weight]) => ({ text, weight }));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = new Map<string, RegExp>();

function termPattern(term: string): RegExp {
  let pattern = patterns.get(term);
  if (!pattern) {
    // Whole terms only: "sql" doesn't match "nosql" or "sqlite"; "c++" and "node.js" work.
    pattern = new RegExp(`(?<![a-z0-9+#.])${escape(term)}(?![a-z0-9+#])`, "i");
    patterns.set(term, pattern);
  }
  return pattern;
}

/** 0–100: the weights of terms found, a title match counting double, each term once. */
export function codeScore(posting: Pick<CachedPosting, "title" | "description">, terms: readonly Term[]): number {
  let raw = 0;
  for (const term of terms) {
    const pattern = termPattern(term.text);
    if (pattern.test(posting.title)) raw += term.weight * 2;
    else if (pattern.test(posting.description)) raw += term.weight;
  }
  return Math.round(Math.min(1, raw / SCORE_FULL) * 100);
}

export function matchesPreferences(posting: Pick<CachedPosting, "location" | "remote" | "roleKind">, prefs: MatchPreferences): boolean {
  if (prefs.remoteOnly) {
    if (!posting.remote) return false;
  } else if (prefs.location) {
    const here = (posting.location ?? "").toLowerCase().includes(prefs.location.toLowerCase());
    if (!here && !(prefs.includeRemote && posting.remote)) return false;
  } else if (!prefs.includeRemote && posting.remote) {
    return false;
  }
  if (prefs.roleKinds.length > 0) {
    if (posting.roleKind === null) return !(prefs.roleKinds.length === 1 && prefs.roleKinds[0] === "internship");
    if (!prefs.roleKinds.includes(posting.roleKind)) return false;
  }
  return true;
}

export function findCandidates(
  postings: readonly CachedPosting[],
  profile: Pick<ResumeProfile, "skills" | "experience" | "education">,
  prefs: MatchPreferences,
  now: Date,
): Candidate[] {
  const terms = buildTerms(profile);
  const oldest = now.getTime() - JOB_LIMITS.maxAgeDays * DAY_MS;
  return dedupe(postings)
    .filter((posting) => posting.postedAt.getTime() >= oldest && matchesPreferences(posting, prefs))
    .map((posting) => ({ ...posting, codeScore: codeScore(posting, terms) }))
    .filter((candidate) => candidate.codeScore > 0)
    .sort((a, b) => b.codeScore - a.codeScore || b.postedAt.getTime() - a.postedAt.getTime());
}
