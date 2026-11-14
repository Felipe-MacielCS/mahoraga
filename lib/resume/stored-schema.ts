import { z } from "zod";
import { NOT_CHECKED_CATEGORIES } from "./constants";

// What a tailored resume stores (data-model.md "content" and "report"). Rows
// are parsed with these when read back (Principle III): jsonb is only as
// trustworthy as the code that wrote it.

const sourced = z.strictObject({ text: z.string().min(1).max(400), sources: z.array(z.uuid()).min(1).max(6) });

const resumeEntrySchema = z.strictObject({
  id: z.uuid(),
  heading: z.string(),
  subheading: z.string().optional(),
  dates: z.string().optional(),
  bullets: z.array(sourced),
});

export const SECTION_KEYS = ["summary", "education", "experience", "projects", "skills"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const resumeContentSchema = z.strictObject({
  sectionOrder: z.array(z.enum(SECTION_KEYS)),
  // The type scale the fill loop chose (research.md §R14); 0 is a 10 pt body.
  layout: z.strictObject({ scale: z.union([z.literal(0), z.literal(1), z.literal(2)]) }).optional(),
  summary: z.array(sourced).optional(),
  experience: z.array(resumeEntrySchema),
  projects: z.array(resumeEntrySchema),
  education: z.array(
    z.strictObject({
      id: z.uuid(),
      school: z.string(),
      credential: z.string(),
      fieldOfStudy: z.string().optional(),
      dates: z.string().optional(),
      gpa: z.string().optional(),
      honors: z.string().optional(),
      courses: z.array(z.strictObject({ id: z.uuid(), title: z.string() })),
    }),
  ),
  skills: z.array(
    z.strictObject({
      category: z.string().nullable(),
      items: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
    }),
  ),
});

export type ResumeContent = z.infer<typeof resumeContentSchema>;
export type ResumeEntry = z.infer<typeof resumeEntrySchema>;
export type SourcedText = z.infer<typeof sourced>;

export const matchReportSchema = z.strictObject({
  // `category` picks the profile section the report links to (FR-025b).
  unmet: z.array(
    z.strictObject({
      text: z.string().max(300),
      kind: z.enum(["hard", "required", "preferred"]),
      category: z.enum(["skill", "experience", "education", "other"]).optional(),
    }),
  ),
  notChecked: z.array(z.strictObject({ text: z.string().max(300), category: z.enum(NOT_CHECKED_CATEGORIES) })),
  suggestions: z.array(z.string().max(300)).max(6),
  // FR-025a: still under 90% full after filling (research.md §R14).
  pageNotFull: z.boolean().optional(),
});

export type MatchReport = z.infer<typeof matchReportSchema>;

export const fingerprintsSchema = z.record(z.string().regex(/^[a-z]+:[0-9a-f-]{36}$/), z.string().regex(/^[0-9a-f]{64}$/));
export type Fingerprints = z.infer<typeof fingerprintsSchema>;

export const emptyReport = (): MatchReport => ({ unmet: [], notChecked: [], suggestions: [] });
