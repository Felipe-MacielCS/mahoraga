// Fixed lists shared by the database schema, the Zod schemas and the forms.
// No imports, so client components can use them (db/schema.ts re-exports them).

export const SETUP_STEPS = ["contact", "experience", "education", "projects", "skills", "transcript"] as const;

/** Accepted GPA scales (data-model.md education_entries). */
export const GPA_SCALES = [4.0, 4.3, 5.0, 10.0] as const;

/** Accepted transcript grades; no grade means in progress (FR-019b). */
export const GRADES = [
  "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F", "Pass", "Fail", "Withdrawn",
] as const;

export type Grade = (typeof GRADES)[number];

/** Limits per user (spec Assumptions, data-model.md "Limits"). */
export const LIMITS = {
  entries: 50,
  accomplishments: 30,
  skills: 200,
  courses: 300,
  projectSkills: 50,
} as const;
