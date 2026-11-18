import type { RoleKind } from "./constants";

// Role kind (research.md §R4): from the source's own field when it has one
// (Lever commitment, Arbeitnow job types, Remote OK tags), otherwise from
// words in the title. Unknown stays null.

const PATTERNS: [RoleKind, RegExp][] = [
  ["internship", /\b(?:intern|interns|internship|internships|co-?op|werkstudent(?:in)?|working student|praktikum|praktikant(?:in)?|stage|stagiaire|trainee|apprentice(?:ship)?)\b/i],
  ["part_time", /\b(?:part[\s-]?time|teilzeit\w*|minijob)\b/i],
  ["contract", /\b(?:contract|contractor|freelance\w*|temporary|befristet\w*|fixed[\s-]term)\b/i],
  ["full_time", /\b(?:full[\s-]?time|fulltime|vollzeit|permanent|unbefristet\w*|cdi)\b/i],
];

function kindOf(text: string): RoleKind | null {
  for (const [kind, pattern] of PATTERNS) if (pattern.test(text)) return kind;
  return null;
}

/** The first known kind among the source's fields, else from the title, else null. */
export function roleKindFrom(fields: readonly (string | null | undefined)[], title?: string | null): RoleKind | null {
  for (const field of fields) {
    const kind = field ? kindOf(field) : null;
    if (kind) return kind;
  }
  return title ? kindOf(title) : null;
}
