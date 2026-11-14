import type { AccomplishmentRefItem, EntryRefItem, RefIndex } from "./ai-input";
import { TAILOR_LIMITS, type RejectionReason } from "./constants";
import { numberTokens, union } from "./numbers";
import type { ModelOutput } from "./output-schema";
import { termsAllowed } from "./terms";

// The truthfulness and style checks (Principle I, research.md §R4, FR-007 to
// FR-009, FR-014, FR-015). Pure: no database, no AI. Every bullet and summary
// sentence passes through here before anything is shown or stored.

export type DraftBullet = { text: string; sources: string[] };
export type DraftEntry = { ref: string; rank: number; bullets: DraftBullet[] };
export type Rejection = { entryRef: string | null; bullet: DraftBullet; reasons: RejectionReason[] };

// "I" but not "I/O"; lowercase "us" only, so "US" (the country) is fine.
const PRONOUN = /(?<![\w/])I(?![\w/])|\b(?:[Mm]e|[Mm]y|[Mm]ine|[Ww]e|[Oo]ur|us)\b/;

// A citation the model wrote into the text instead of `sources`: "(a6)",
// "(a6, a7)", "[x1]" or "(sources: a6)". Left in, its digits fail the number
// check and the ref itself fails the tool-name check (FR-008a), so every
// bullet was rejected with the real provider.
const REF_MARKER = /\s*[([](?:sources?:\s*)?[axpdcs]\d{1,3}(?:\s*[,;/]\s*[axpdcs]\d{1,3})*[)\]]/gi;

/** Removes citation markers from model-written text, before it is checked or shown. */
export function stripRefMarkers(text: string): string {
  return text.replace(REF_MARKER, "").trim();
}

const clean = <T extends { text: string }>(item: T): T => ({ ...item, text: stripRefMarkers(item.text) });

/** The model's answer with citation markers removed from every text it wrote. */
export function cleanOutput(output: ModelOutput): ModelOutput {
  return {
    ...output,
    summary: output.summary.map(clean),
    entries: output.entries.map((entry) => ({ ...entry, bullets: entry.bullets.map(clean) })),
    suggestions: output.suggestions.map(stripRefMarkers),
  };
}

/** The bullet's opening verb, for the repeat rule. */
export function openingVerb(text: string): string {
  return (text.trim().split(/\s+/)[0] ?? "").toLowerCase().replace(/[^a-z-]/g, "");
}

function accomplishment(index: RefIndex, ref: string): AccomplishmentRefItem | null {
  const item = index.get(ref);
  return item?.kind === "accomplishment" ? item : null;
}

function entry(index: RefIndex, ref: string): EntryRefItem | null {
  const item = index.get(ref);
  return item?.kind === "experience" || item?.kind === "project" ? item : null;
}

/**
 * Checks shared by bullets and summary sentences. Terms (FR-008a) may come
 * from the sources, their entries and the skills, or, for the summary, from
 * anywhere in the profile.
 */
function commonReasons(
  bullet: DraftBullet,
  index: RefIndex,
  scope: "bullet" | "summary",
): { reasons: RejectionReason[]; sources: AccomplishmentRefItem[] } {
  const reasons: RejectionReason[] = [];
  const sources = bullet.sources.map((ref) => accomplishment(index, ref));
  if (bullet.sources.length === 0) reasons.push("NO_SOURCE");
  if (sources.some((source) => source === null)) reasons.push("UNKNOWN_SOURCE");
  const known = sources.filter((source): source is AccomplishmentRefItem => source !== null);

  if (known.length > 0) {
    const allowed = union(
      ...known.map((source) => source.tokens),
      ...known.map((source) => entry(index, source.entryRef)?.tokens ?? []),
    );
    if ([...numberTokens(bullet.text)].some((token) => !allowed.has(token))) reasons.push("NUMBER_NOT_IN_SOURCE");
    const termText =
      scope === "summary"
        ? index.profileText
        : [...known.map((s) => s.text), ...known.map((s) => entry(index, s.entryRef)?.text ?? ""), index.skillText].join(" ");
    if (!termsAllowed(bullet.text, termText)) reasons.push("TERM_NOT_IN_PROFILE");
  }
  if (PRONOUN.test(bullet.text)) reasons.push("PRONOUN");
  if (bullet.text.length > TAILOR_LIMITS.bulletMax) reasons.push("TOO_LONG");
  return { reasons, sources: known };
}

export type VerifiedEntries = {
  entries: DraftEntry[];
  rejected: Rejection[];
  verbCounts: Map<string, number>;
};

/**
 * Checks every bullet, in rank order, and keeps the ones that pass. A bullet
 * must cite accomplishments of the entry it is listed under only. The third
 * bullet opening with the same verb is rejected; pass `verbCounts` from an
 * earlier pass to count across a retry.
 */
export function verifyEntries(
  draft: DraftEntry[],
  index: RefIndex,
  verbCounts: Map<string, number> = new Map(),
): VerifiedEntries {
  const entries: DraftEntry[] = [];
  const rejected: Rejection[] = [];
  const counts = new Map(verbCounts);

  for (const item of [...draft].sort((a, b) => a.rank - b.rank)) {
    if (!entry(index, item.ref)) {
      for (const bullet of item.bullets) rejected.push({ entryRef: item.ref, bullet, reasons: ["UNKNOWN_SOURCE"] });
      continue;
    }
    const kept: DraftBullet[] = [];
    for (const bullet of item.bullets) {
      const { reasons, sources } = commonReasons(bullet, index, "bullet");
      if (sources.some((source) => source.entryRef !== item.ref)) reasons.push("MIXED_ENTRIES");
      const verb = openingVerb(bullet.text);
      if (reasons.length === 0 && verb && (counts.get(verb) ?? 0) >= 2) reasons.push("VERB_REPEATED");
      if (reasons.length > 0) {
        rejected.push({ entryRef: item.ref, bullet, reasons });
        continue;
      }
      if (verb) counts.set(verb, (counts.get(verb) ?? 0) + 1);
      kept.push(bullet);
    }
    entries.push({ ref: item.ref, rank: item.rank, bullets: kept });
  }
  return { entries, rejected, verbCounts: counts };
}

/** Summary sentences: the same checks except the single-entry rule (FR-014). */
export function verifySummary(sentences: DraftBullet[], index: RefIndex): { kept: DraftBullet[]; rejected: Rejection[] } {
  const kept: DraftBullet[] = [];
  const rejected: Rejection[] = [];
  for (const sentence of sentences) {
    const { reasons } = commonReasons(sentence, index, "summary");
    if (reasons.length > 0) rejected.push({ entryRef: null, bullet: sentence, reasons });
    else kept.push(sentence);
  }
  return { kept, rejected };
}

/** Rejection counts per reason code, for the generation event (FR-037). */
export function countReasons(rejections: Rejection[]): Partial<Record<RejectionReason, number>> {
  const counts: Partial<Record<RejectionReason, number>> = {};
  for (const rejection of rejections) for (const reason of rejection.reasons) counts[reason] = (counts[reason] ?? 0) + 1;
  return counts;
}
