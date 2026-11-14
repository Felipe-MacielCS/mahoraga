import { z } from "zod";
import { normalizeEmail } from "@/lib/auth/schemas";
import { normalizePhone } from "./phone";
import { GPA_SCALES, GRADES, LIMITS } from "./constants";
import { skillKey } from "./skill-key";
import { monthField, optionalMonth, optionalText, requiredText } from "./text";
import { hostOf, isGitHubHost, isLinkedInHost, normalizeUrl, URL_MAX } from "./urls";

// Zod schemas for every profile input (research.md §R7). Messages are profile
// error codes (lib/profile/messages.ts). Sections are added per user story.

// ---------------------------------------------------------------------------
// Contact details (User Story 1, FR-001 to FR-008). No location (FR-008).
// ---------------------------------------------------------------------------

const contactEmail = z
  .string({ error: "REQUIRED" })
  .transform(normalizeEmail)
  .pipe(z.string().min(1, { error: "REQUIRED" }).max(254, { error: "TOO_LONG" }))
  .pipe(z.email({ error: "INVALID_EMAIL" }));

const optionalPhone = optionalText(40).pipe(
  z
    .string()
    .nullable()
    .transform((value, ctx) => {
      if (value === null) return null;
      const e164 = normalizePhone(value);
      if (!e164) ctx.addIssue({ code: "custom", message: "INVALID_PHONE" });
      return e164;
    }),
);

/** An optional link, normalized to a web address, optionally limited to one site. */
const optionalLink = (site?: { isHost: (host: string) => boolean; code: "NOT_LINKEDIN" | "NOT_GITHUB" }) =>
  optionalText(URL_MAX).pipe(
    z
      .string()
      .nullable()
      .transform((value, ctx) => {
        if (value === null) return null;
        const url = normalizeUrl(value);
        if (!url) {
          ctx.addIssue({ code: "custom", message: "INVALID_URL" });
          return null;
        }
        if (url.length > URL_MAX) {
          ctx.addIssue({ code: "custom", message: "TOO_LONG" });
          return null;
        }
        if (site && !site.isHost(hostOf(url))) {
          ctx.addIssue({ code: "custom", message: site.code });
          return null;
        }
        return url;
      }),
  );

export const optionalWebLink = optionalLink();

export const contactSchema = z.object({
  fullName: requiredText(200),
  preferredName: optionalText(200),
  contactEmail,
  phone: optionalPhone,
  linkedinUrl: optionalLink({ isHost: isLinkedInHost, code: "NOT_LINKEDIN" }),
  githubUrl: optionalLink({ isHost: isGitHubHost, code: "NOT_GITHUB" }),
  websiteUrl: optionalWebLink,
});

export type ContactInput = z.infer<typeof contactSchema>;

/** The name shown on resumes (FR-007). */
export function resumeName(contact: { fullName: string; preferredName: string | null }): string {
  return contact.preferredName ?? contact.fullName;
}

// ---------------------------------------------------------------------------
// Shared entry parts
// ---------------------------------------------------------------------------

/** An entry's id from a form: absent or empty for a new entry, else a uuid. */
export const optionalId = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || undefined)
  .pipe(z.uuid({ error: "NOT_FOUND" }).optional());

const accomplishmentRow = z.object({
  id: optionalId,
  text: z
    .string()
    .nullish()
    .transform((value) => (value ?? "").trim())
    .pipe(z.string().max(500, { error: "TOO_LONG" })),
});

/**
 * The bullets of an experience or project entry (FR-017, FR-019). Blank rows
 * are dropped, so emptying an existing bullet removes it; at least one must
 * remain. Existing bullets send their id back so it never changes (research.md §R2).
 */
export const accomplishmentsSchema = z.array(accomplishmentRow).transform((rows, ctx) => {
  const kept = rows.filter((row) => row.text !== "");
  if (kept.length === 0) ctx.addIssue({ code: "custom", message: "ACCOMPLISHMENT_REQUIRED" });
  else if (kept.length > LIMITS.accomplishments) ctx.addIssue({ code: "custom", message: "LIMIT_REACHED" });
  return kept;
});

export type AccomplishmentInput = z.infer<typeof accomplishmentsSchema>[number];

/** Adds END_BEFORE_START on `endMonth` when both months are set and out of order. */
function checkMonthOrder(value: { startMonth: string | null; endMonth: string | null }, ctx: z.RefinementCtx) {
  if (value.startMonth && value.endMonth && value.endMonth < value.startMonth) {
    ctx.addIssue({ code: "custom", message: "END_BEFORE_START", path: ["endMonth"] });
  }
}

// ---------------------------------------------------------------------------
// Experience (User Story 3, FR-017)
// ---------------------------------------------------------------------------

export const experienceSchema = z
  .object({
    id: optionalId,
    title: requiredText(200),
    organization: requiredText(200),
    roleType: optionalText(50),
    startMonth: monthField,
    endMonth: optionalMonth,
    isCurrent: z.boolean(),
    accomplishments: accomplishmentsSchema,
  })
  .superRefine((value, ctx) => {
    if (value.isCurrent) return;
    if (value.endMonth === null) ctx.addIssue({ code: "custom", message: "REQUIRED", path: ["endMonth"] });
    else checkMonthOrder(value, ctx);
  })
  // A current role has no end month (data-model.md: exactly one of the two).
  .transform((value) => (value.isCurrent ? { ...value, endMonth: null } : value));

export type ExperienceInput = z.infer<typeof experienceSchema>;

// ---------------------------------------------------------------------------
// Education (User Story 4, FR-018, FR-018a)
// ---------------------------------------------------------------------------

const DECIMAL_2 = /^\d{1,2}(\.\d{1,2})?$/;

const optionalGpa = optionalText(10).pipe(
  z
    .string()
    .nullable()
    .transform((value, ctx) => {
      if (value === null) return null;
      if (!DECIMAL_2.test(value)) {
        ctx.addIssue({ code: "custom", message: "INVALID_GPA" });
        return null;
      }
      return Number(value);
    }),
);

const optionalGpaScale = optionalText(10).pipe(
  z
    .string()
    .nullable()
    .transform((value, ctx) => {
      if (value === null) return null;
      const scale = Number(value);
      if (!(GPA_SCALES as readonly number[]).includes(scale)) {
        ctx.addIssue({ code: "custom", message: "INVALID_GPA" });
        return null;
      }
      return scale;
    }),
);

export const educationSchema = z
  .object({
    id: optionalId,
    school: requiredText(200),
    credential: requiredText(200),
    fieldOfStudy: optionalText(200),
    startMonth: optionalMonth,
    endMonth: optionalMonth,
    gpa: optionalGpa,
    gpaScale: optionalGpaScale,
    honors: optionalText(200),
  })
  .superRefine((value, ctx) => {
    checkMonthOrder(value, ctx);
    if (value.gpa === null) return;
    if (value.gpaScale === null) ctx.addIssue({ code: "custom", message: "GPA_SCALE_REQUIRED", path: ["gpaScale"] });
    else if (value.gpa > value.gpaScale) ctx.addIssue({ code: "custom", message: "INVALID_GPA", path: ["gpa"] });
  })
  // The GPA and its scale are stored together or not at all.
  .transform((value) => (value.gpa === null ? { ...value, gpaScale: null } : value));

export type EducationInput = z.infer<typeof educationSchema>;

// ---------------------------------------------------------------------------
// Projects (User Story 5, FR-019, FR-019i) and skills (User Story 6, FR-019a)
// ---------------------------------------------------------------------------

/** Skill names typed on a project: trimmed, blanks dropped, duplicates (by key) merged. */
const projectSkillNames = z
  .array(
    z
      .string()
      .transform((value) => value.trim())
      .pipe(z.string().max(100, { error: "TOO_LONG" })),
  )
  .transform((names, ctx) => {
    const seen = new Set<string>();
    const kept: string[] = [];
    for (const name of names) {
      if (name === "") continue;
      const key = skillKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push(name);
    }
    if (kept.length > LIMITS.projectSkills) ctx.addIssue({ code: "custom", message: "LIMIT_REACHED" });
    return kept;
  });

export const projectSchema = z
  .object({
    id: optionalId,
    name: requiredText(200),
    role: optionalText(200),
    startMonth: optionalMonth,
    endMonth: optionalMonth,
    url: optionalWebLink,
    skills: projectSkillNames,
    accomplishments: accomplishmentsSchema,
  })
  .superRefine(checkMonthOrder);

export type ProjectInput = z.infer<typeof projectSchema>;

export const skillSchema = z.object({
  name: requiredText(100),
  category: optionalText(50),
});

export type SkillInput = z.infer<typeof skillSchema>;

// ---------------------------------------------------------------------------
// Transcript (User Story 7, FR-019b to FR-019f)
// ---------------------------------------------------------------------------

const optionalGrade = optionalText(20).pipe(
  z
    .string()
    .nullable()
    .refine((value) => value === null || (GRADES as readonly string[]).includes(value), { error: "INVALID_GRADE" }),
);

/** Credits from a form (text) or an import preview (number). */
const optionalCredits = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((value, ctx) => {
    if (value === null || value === undefined) return null;
    const text = typeof value === "number" ? String(value) : value.trim();
    if (text === "") return null;
    if (!DECIMAL_2.test(text)) {
      ctx.addIssue({ code: "custom", message: "INVALID_CREDITS" });
      return null;
    }
    return Number(text);
  });

/** One course row, without its school (shared by manual entry and import). */
const courseFields = {
  code: optionalText(20),
  title: requiredText(200),
  term: requiredText(50),
  grade: optionalGrade,
  credits: optionalCredits,
};

export const courseSchema = z.object({
  id: optionalId,
  educationId: z.uuid({ error: "SCHOOL_REQUIRED" }),
  ...courseFields,
});

export type CourseInput = z.infer<typeof courseSchema>;

export const confirmCoursesSchema = z.object({
  educationId: z.uuid({ error: "NOT_FOUND" }),
  courses: z
    .array(z.object(courseFields))
    .min(1, { error: "REQUIRED" })
    .max(LIMITS.courses, { error: "LIMIT_REACHED" }),
});

export type ConfirmedCourse = z.infer<typeof confirmCoursesSchema>["courses"][number];

/** The exact body of a successful transcript upload (contracts/transcript-import.md). */
export const importPreviewSchema = z.strictObject({
  educationId: z.uuid(),
  courses: z.array(
    z.strictObject({
      code: z.string().max(20).nullable(),
      title: z.string().min(1).max(200),
      term: z.string().max(50).nullable(),
      grade: z.enum(GRADES).nullable(),
      gradeUnrecognized: z.boolean(),
      credits: z.number().min(0).max(99.99).nullable(),
      duplicate: z.boolean(),
    }),
  ),
});

export type ImportPreview = z.infer<typeof importPreviewSchema>;

// ---------------------------------------------------------------------------
// Drafts (research.md §R3, contracts/profile-actions.md "Drafts")
// ---------------------------------------------------------------------------

export const ENTRY_KINDS = ["experience", "education", "project", "course"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export type FormKey = { kind: "contact" } | { kind: "tailor" } | { kind: EntryKind; id: string | null };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ENTRY_FORM_KEY = new RegExp(`^(${ENTRY_KINDS.join("|")}):(new|${UUID})$`);

/** `contact`, `tailor`, `<kind>:new` or `<kind>:<uuid>`; null for anything else. */
export function parseFormKey(raw: string): FormKey | null {
  if (raw === "contact") return { kind: "contact" };
  // The pasted job description on /resumes/new (feature 003, data-model.md).
  if (raw === "tailor") return { kind: "tailor" };
  const match = ENTRY_FORM_KEY.exec(raw);
  if (!match) return null;
  return { kind: match[1] as EntryKind, id: match[2] === "new" ? null : match[2] };
}

export const DRAFT_VALUE_MAX = 2000;
// The table allows 32 KB of stored jsonb; checking the JSON text against a
// slightly lower limit keeps every accepted draft under it.
export const DRAFT_TOTAL_MAX = 30 * 1024;

export type DraftValue = string | boolean | string[];
export type DraftValues = Record<string, DraftValue>;

const draftValue = z.unknown().superRefine((value, ctx) => {
  if (typeof value === "boolean") return;
  if (typeof value === "string") {
    if (value.length > DRAFT_VALUE_MAX) ctx.addIssue({ code: "custom", message: "TOO_LONG" });
    return;
  }
  if (Array.isArray(value) && value.length <= 100 && value.every((item) => typeof item === "string")) {
    if (value.some((item: string) => item.length > DRAFT_VALUE_MAX)) ctx.addIssue({ code: "custom", message: "TOO_LONG" });
    return;
  }
  ctx.addIssue({ code: "custom", message: "UNKNOWN" });
});

// The `tailor` draft holds one long value: the job description (feature 003).
export const TAILOR_DRAFT_VALUE_MAX = 15_000;
export const TAILOR_DRAFT_TOTAL_MAX = 60 * 1024;

/** The job description draft: one field, up to 15,000 characters (specs/003-resume-tailoring/data-model.md). */
export const tailorDraftSchema = z
  .strictObject({ jobDescription: z.string().max(TAILOR_DRAFT_VALUE_MAX, { error: "TOO_LONG" }) })
  .superRefine((values, ctx) => {
    if (new TextEncoder().encode(JSON.stringify(values)).length > TAILOR_DRAFT_TOTAL_MAX) ctx.addIssue({ code: "custom", message: "TOO_LONG" });
  })
  .transform((values) => values as DraftValues);

/**
 * Lenient on purpose: no required fields and no field rules, so half-typed or
 * invalid input is kept (FR-012c). Only shape and size are checked.
 */
export const draftValuesSchema = z
  .record(z.string().regex(/^[a-zA-Z0-9_.]{1,64}$/, { error: "UNKNOWN" }), draftValue)
  .superRefine((values, ctx) => {
    if (JSON.stringify(values).length > DRAFT_TOTAL_MAX) ctx.addIssue({ code: "custom", message: "TOO_LONG" });
  })
  .transform((values) => values as DraftValues);
