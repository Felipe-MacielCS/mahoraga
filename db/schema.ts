import { type SQL, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authenticatedRole, authUsers } from "drizzle-orm/supabase";
import { GPA_SCALES, GRADES, SETUP_STEPS } from "../lib/profile/constants";
import { AI_REVIEW_STATES, JOB_SOURCES, ROLE_KINDS, SEARCH_STATUSES } from "../lib/jobs/constants";
import { GENERATION_OUTCOMES, RESUME_STATUSES } from "../lib/resume/constants";

// See specs/001-user-auth/data-model.md. RLS is on for every table (Constitution V).

export const users = pgTable(
  "users",
  {
    id: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    // Drives post-sign-in routing; set by feature 002's markProfileSetupComplete.
    profileSetupComplete: boolean("profile_setup_complete").notNull().default(false),
    firstSignedInAt: timestamp("first_signed_in_at", { withTimezone: true }),
    passwordSet: boolean("password_set").notNull().default(false),
    emailVerified: boolean("email_verified").notNull().default(false),
    // Open reset window: set by /auth/confirm, consumed by setNewPassword.
    passwordResetUntil: timestamp("password_reset_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    pgPolicy("users_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${table.id} = (select auth.uid())`,
    }),
  ],
).enableRLS();

// No policies: only the server (adminDb) can read or write it.
export const authRateLimits = pgTable("auth_rate_limits", {
  key: text().primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer().notNull(),
}).enableRLS();

// ---------------------------------------------------------------------------
// Feature 002: user profile (specs/002-user-profile/data-model.md).
//
// Every table: owner column `user_id` defaulting to auth.uid(), RLS on, and
// one policy per operation scoped to the owner (research.md §R1). Child rows
// reference their parent by (parent_id, user_id), so a child can never point
// at another user's parent. Entry ids are random UUIDs that are never updated
// or reused (research.md §R2). Month columns hold the first day of a month.
// The deferrable unique (user_id, position) on project_entries and skills is
// in a custom migration, because Drizzle can't declare deferrable constraints.
// ---------------------------------------------------------------------------

const ownerId = () =>
  uuid("user_id")
    .notNull()
    .default(sql`auth.uid()`)
    .references(() => users.id, { onDelete: "cascade" });

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

/** Select, insert, update and delete, each for the row's owner only. */
function ownerPolicies(name: string, userId: AnyPgColumn) {
  const own = sql`${userId} = (select auth.uid())`;
  return [
    pgPolicy(`${name}_select_own`, { for: "select", to: authenticatedRole, using: own }),
    pgPolicy(`${name}_insert_own`, { for: "insert", to: authenticatedRole, withCheck: own }),
    pgPolicy(`${name}_update_own`, { for: "update", to: authenticatedRole, using: own, withCheck: own }),
    pgPolicy(`${name}_delete_own`, { for: "delete", to: authenticatedRole, using: own }),
  ];
}

/** Required text: not blank after trimming, at most `max` characters. */
const requiredLength = (column: AnyPgColumn, max: number): SQL =>
  sql`length(trim(${column})) > 0 and length(${column}) <= ${sql.raw(String(max))}`;
const maxLength = (column: AnyPgColumn, max: number): SQL => sql`length(${column}) <= ${sql.raw(String(max))}`;
const firstOfMonth = (column: AnyPgColumn): SQL => sql`extract(day from ${column}) = 1`;

// The lists live in lib/profile/constants.ts so client forms can use them
// without importing the database schema.
export { GPA_SCALES, GRADES, SETUP_STEPS };

const quotedList = (values: readonly (string | number)[]) =>
  sql.raw(values.map((v) => (typeof v === "number" ? v.toFixed(1) : `'${v}'`)).join(", "));

// One per user: contact details and setup progress. No location (FR-008).
export const profiles = pgTable(
  "profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .default(sql`auth.uid()`)
      .references(() => users.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    preferredName: text("preferred_name"),
    contactEmail: text("contact_email").notNull(),
    phone: text("phone"),
    linkedinUrl: text("linkedin_url"),
    githubUrl: text("github_url"),
    websiteUrl: text("website_url"),
    setupStep: text("setup_step").notNull().default("contact"),
    skippedSteps: text("skipped_steps").array().notNull().default(sql`'{}'::text[]`),
    ...timestamps,
  },
  (t) => [
    check("profiles_full_name_length", requiredLength(t.fullName, 200)),
    check("profiles_preferred_name_length", maxLength(t.preferredName, 200)),
    check("profiles_contact_email_length", requiredLength(t.contactEmail, 254)),
    check("profiles_phone_e164", sql`${t.phone} ~ '^\\+[1-9][0-9]{7,14}$'`),
    check("profiles_linkedin_url_length", maxLength(t.linkedinUrl, 2048)),
    check("profiles_github_url_length", maxLength(t.githubUrl, 2048)),
    check("profiles_website_url_length", maxLength(t.websiteUrl, 2048)),
    check("profiles_setup_step_valid", sql`${t.setupStep} in (${quotedList(SETUP_STEPS)})`),
    check(
      "profiles_skipped_steps_valid",
      sql`${t.skippedSteps} <@ array[${quotedList(SETUP_STEPS.filter((s) => s !== "contact"))}]::text[]`,
    ),
    ...ownerPolicies("profiles", t.userId),
  ],
).enableRLS();

export const experienceEntries = pgTable(
  "experience_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    title: text("title").notNull(),
    organization: text("organization").notNull(),
    roleType: text("role_type"),
    startMonth: date("start_month", { mode: "string" }).notNull(),
    endMonth: date("end_month", { mode: "string" }),
    isCurrent: boolean("is_current").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    unique("experience_entries_id_user_id_key").on(t.id, t.userId),
    check("experience_entries_title_length", requiredLength(t.title, 200)),
    check("experience_entries_organization_length", requiredLength(t.organization, 200)),
    check("experience_entries_role_type_length", maxLength(t.roleType, 50)),
    check("experience_entries_start_month_first", firstOfMonth(t.startMonth)),
    check("experience_entries_end_month_first", firstOfMonth(t.endMonth)),
    check("experience_entries_end_after_start", sql`${t.endMonth} >= ${t.startMonth}`),
    check("experience_entries_current_xor_end", sql`${t.isCurrent} = (${t.endMonth} is null)`),
    ...ownerPolicies("experience_entries", t.userId),
  ],
).enableRLS();

export const educationEntries = pgTable(
  "education_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    school: text("school").notNull(),
    credential: text("credential").notNull(),
    fieldOfStudy: text("field_of_study"),
    startMonth: date("start_month", { mode: "string" }),
    endMonth: date("end_month", { mode: "string" }),
    gpa: numeric("gpa", { precision: 4, scale: 2, mode: "number" }),
    gpaScale: numeric("gpa_scale", { precision: 3, scale: 1, mode: "number" }),
    honors: text("honors"),
    ...timestamps,
  },
  (t) => [
    unique("education_entries_id_user_id_key").on(t.id, t.userId),
    check("education_entries_school_length", requiredLength(t.school, 200)),
    check("education_entries_credential_length", requiredLength(t.credential, 200)),
    check("education_entries_field_of_study_length", maxLength(t.fieldOfStudy, 200)),
    check("education_entries_honors_length", maxLength(t.honors, 200)),
    check("education_entries_start_month_first", firstOfMonth(t.startMonth)),
    check("education_entries_end_month_first", firstOfMonth(t.endMonth)),
    check("education_entries_end_after_start", sql`${t.endMonth} >= ${t.startMonth}`),
    check("education_entries_gpa_scale_valid", sql`${t.gpaScale} in (${quotedList(GPA_SCALES)})`),
    check("education_entries_gpa_range", sql`${t.gpa} >= 0 and ${t.gpa} <= ${t.gpaScale}`),
    check("education_entries_gpa_with_scale", sql`(${t.gpa} is null) = (${t.gpaScale} is null)`),
    ...ownerPolicies("education_entries", t.userId),
  ],
).enableRLS();

export const projectEntries = pgTable(
  "project_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    name: text("name").notNull(),
    role: text("role"),
    startMonth: date("start_month", { mode: "string" }),
    endMonth: date("end_month", { mode: "string" }),
    url: text("url"),
    position: integer("position").notNull(),
    ...timestamps,
  },
  (t) => [
    unique("project_entries_id_user_id_key").on(t.id, t.userId),
    check("project_entries_name_length", requiredLength(t.name, 200)),
    check("project_entries_role_length", maxLength(t.role, 200)),
    check("project_entries_url_length", maxLength(t.url, 2048)),
    check("project_entries_start_month_first", firstOfMonth(t.startMonth)),
    check("project_entries_end_month_first", firstOfMonth(t.endMonth)),
    check("project_entries_end_after_start", sql`${t.endMonth} >= ${t.startMonth}`),
    ...ownerPolicies("project_entries", t.userId),
  ],
).enableRLS();

// Bullets of an experience or project entry, each with its own permanent id
// so a resume bullet can cite it (spec Key Entities).
export const accomplishments = pgTable(
  "accomplishments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    experienceId: uuid("experience_id"),
    projectId: uuid("project_id"),
    text: text("text").notNull(),
    position: integer("position").notNull(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: "accomplishments_experience_fk",
      columns: [t.experienceId, t.userId],
      foreignColumns: [experienceEntries.id, experienceEntries.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "accomplishments_project_fk",
      columns: [t.projectId, t.userId],
      foreignColumns: [projectEntries.id, projectEntries.userId],
    }).onDelete("cascade"),
    check("accomplishments_one_parent", sql`num_nonnulls(${t.experienceId}, ${t.projectId}) = 1`),
    check("accomplishments_text_length", requiredLength(t.text, 500)),
    ...ownerPolicies("accomplishments", t.userId),
  ],
).enableRLS();

export const skills = pgTable(
  "skills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    name: text("name").notNull(),
    // lower(trim(name)) with inner spaces collapsed (lib/profile/skill-key.ts).
    nameKey: text("name_key").notNull(),
    category: text("category"),
    position: integer("position").notNull(),
    ...timestamps,
  },
  (t) => [
    unique("skills_id_user_id_key").on(t.id, t.userId),
    unique("skills_user_id_name_key_key").on(t.userId, t.nameKey),
    check("skills_name_length", requiredLength(t.name, 100)),
    check("skills_name_key_length", requiredLength(t.nameKey, 100)),
    check("skills_category_length", maxLength(t.category, 50)),
    ...ownerPolicies("skills", t.userId),
  ],
).enableRLS();

// Skills used on a project (FR-019i). A relationship, not an entry: no id.
export const projectSkills = pgTable(
  "project_skills",
  {
    projectId: uuid("project_id").notNull(),
    skillId: uuid("skill_id").notNull(),
    userId: ownerId(),
  },
  (t) => [
    primaryKey({ name: "project_skills_pkey", columns: [t.projectId, t.skillId] }),
    foreignKey({
      name: "project_skills_project_fk",
      columns: [t.projectId, t.userId],
      foreignColumns: [projectEntries.id, projectEntries.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "project_skills_skill_fk",
      columns: [t.skillId, t.userId],
      foreignColumns: [skills.id, skills.userId],
    }).onDelete("cascade"),
    ...ownerPolicies("project_skills", t.userId),
  ],
).enableRLS();

export const transcriptCourses = pgTable(
  "transcript_courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    educationId: uuid("education_id").notNull(),
    code: text("code"),
    title: text("title").notNull(),
    term: text("term").notNull(),
    // Null means in progress (FR-019b).
    grade: text("grade"),
    credits: numeric("credits", { precision: 4, scale: 2, mode: "number" }),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: "transcript_courses_education_fk",
      columns: [t.educationId, t.userId],
      foreignColumns: [educationEntries.id, educationEntries.userId],
    }).onDelete("cascade"),
    check("transcript_courses_code_length", maxLength(t.code, 20)),
    check("transcript_courses_title_length", requiredLength(t.title, 200)),
    check("transcript_courses_term_length", requiredLength(t.term, 50)),
    check("transcript_courses_grade_valid", sql`${t.grade} in (${quotedList(GRADES)})`),
    check("transcript_courses_credits_range", sql`${t.credits} >= 0 and ${t.credits} <= 99.99`),
    ...ownerPolicies("transcript_courses", t.userId),
  ],
).enableRLS();

// Auto-saved form input (research.md §R3). Never an entry: no permanent id,
// and nothing outside its own form reads it (FR-012c).
export const profileDrafts = pgTable(
  "profile_drafts",
  {
    userId: ownerId(),
    formKey: text("form_key").notNull(),
    data: jsonb("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "profile_drafts_pkey", columns: [t.userId, t.formKey] }),
    check(
      "profile_drafts_form_key_valid",
      sql`${t.formKey} ~ '^(contact|tailor|(experience|education|project|course):(new|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))$'`,
    ),
    // The `tailor` draft (feature 003) holds a job description of up to 15,000
    // characters, which can need more than 32 KB in non-Latin scripts.
    check(
      "profile_drafts_data_size",
      sql`pg_column_size(${t.data}) <= case when ${t.formKey} = 'tailor' then 65536 else 32768 end`,
    ),
    ...ownerPolicies("profile_drafts", t.userId),
  ],
).enableRLS();

// ---------------------------------------------------------------------------
// Feature 003: resume tailoring (specs/003-resume-tailoring/data-model.md).
//
// Users may read and delete their own rows, but only the server writes them
// (research.md §R7): Supabase exposes these tables through its REST API, and
// a user-written resume would skip the truthfulness check, while user-written
// events would reset the daily limit. Server writes are the named adminDb
// functions in db/queries/resumes.ts and db/queries/generation-events.ts.
// ---------------------------------------------------------------------------

/** Select and delete for the row's owner; no insert or update policy. */
function ownerReadDeletePolicies(name: string, userId: AnyPgColumn) {
  const own = sql`${userId} = (select auth.uid())`;
  return [
    pgPolicy(`${name}_select_own`, { for: "select", to: authenticatedRole, using: own }),
    pgPolicy(`${name}_delete_own`, { for: "delete", to: authenticatedRole, using: own }),
  ];
}

const bytesAtMost = (column: AnyPgColumn, max: number): SQL => sql`pg_column_size(${column}) <= ${sql.raw(String(max))}`;

// The unsaved resume (one per user, the latest generation) and saved ones.
export const tailoredResumes = pgTable(
  "tailored_resumes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    status: text("status").notNull(),
    company: text("company"),
    jobTitle: text("job_title"),
    suggestedCompany: text("suggested_company"),
    suggestedJobTitle: text("suggested_job_title"),
    jobDescription: text("job_description").notNull(),
    content: jsonb("content").notNull(),
    report: jsonb("report").notNull(),
    // { "<kind>:<uuid>": "<sha256 hex>" } for every profile item shown (research.md §R8).
    fingerprints: jsonb("fingerprints").notNull(),
    // On an unsaved row: the saved resume it regenerates (FR-031b).
    regeneratesId: uuid("regenerates_id"),
    promptVersion: text("prompt_version").notNull(),
    model: text("model").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    savedAt: timestamp("saved_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    // Feature 004: the found job this resume was made for, as a snapshot
    // (found jobs are replaced by the next search; 004 research.md §R8).
    sourceJobTitle: text("source_job_title"),
    sourceJobCompany: text("source_job_company"),
    sourceJobUrl: text("source_job_url"),
    sourceName: text("source_name"),
  },
  (t) => [
    unique("tailored_resumes_id_user_id_key").on(t.id, t.userId),
    // The migration narrows this to `on delete set null ("regenerates_id")`:
    // a plain set null on a composite key would also null user_id. Drizzle
    // can't declare the column list, so it is edited in the SQL by hand.
    foreignKey({
      name: "tailored_resumes_regenerates_fk",
      columns: [t.regeneratesId, t.userId],
      foreignColumns: [t.id, t.userId],
    }).onDelete("set null"),
    uniqueIndex("tailored_resumes_one_unsaved").on(t.userId).where(sql`status = 'unsaved'`),
    index("tailored_resumes_user_created_idx").on(t.userId, t.createdAt.desc()),
    check("tailored_resumes_status_valid", sql`${t.status} in (${quotedList(RESUME_STATUSES)})`),
    check(
      "tailored_resumes_saved_named",
      sql`${t.status} = 'unsaved' or (${t.company} is not null and ${t.jobTitle} is not null)`,
    ),
    check("tailored_resumes_company_length", requiredLength(t.company, 200)),
    check("tailored_resumes_job_title_length", requiredLength(t.jobTitle, 200)),
    check("tailored_resumes_suggested_company_length", maxLength(t.suggestedCompany, 200)),
    check("tailored_resumes_suggested_job_title_length", maxLength(t.suggestedJobTitle, 200)),
    check(
      "tailored_resumes_job_description_length",
      sql`length(trim(${t.jobDescription})) >= 200 and length(${t.jobDescription}) <= 15000`,
    ),
    check("tailored_resumes_content_size", bytesAtMost(t.content, 65536)),
    check("tailored_resumes_report_size", bytesAtMost(t.report, 32768)),
    check(
      "tailored_resumes_source_job_all_or_none",
      sql`num_nulls(${t.sourceJobTitle}, ${t.sourceJobCompany}, ${t.sourceJobUrl}, ${t.sourceName}) in (0, 4)`,
    ),
    check("tailored_resumes_source_job_title_length", maxLength(t.sourceJobTitle, 300)),
    check("tailored_resumes_source_job_company_length", maxLength(t.sourceJobCompany, 200)),
    check("tailored_resumes_source_job_url_https", sql`${t.sourceJobUrl} like 'https://%' and length(${t.sourceJobUrl}) <= 2000`),
    check("tailored_resumes_source_name_valid", sql`${t.sourceName} in (${quotedList(JOB_SOURCES)})`),
    ...ownerReadDeletePolicies("tailored_resumes", t.userId),
  ],
).enableRLS();

// One row per generation attempt: the daily limit and monitoring (FR-005,
// FR-037). Counts and codes only, never any text.
export const generationEvents = pgTable(
  "generation_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    durationMs: integer("duration_ms"),
    outcome: text("outcome").notNull(),
    countsTowardLimit: boolean("counts_toward_limit").notNull(),
    rejectedCount: integer("rejected_count").notNull().default(0),
    reasonCounts: jsonb("reason_counts").notNull().default(sql`'{}'::jsonb`),
    retried: boolean("retried").notNull().default(false),
    promptVersion: text("prompt_version").notNull(),
    model: text("model").notNull(),
  },
  (t) => [
    index("generation_events_user_started_idx").on(t.userId, t.startedAt.desc()),
    check("generation_events_outcome_valid", sql`${t.outcome} in (${quotedList(GENERATION_OUTCOMES)})`),
    check("generation_events_rejected_count_valid", sql`${t.rejectedCount} >= 0`),
    check("generation_events_reason_counts_object", sql`jsonb_typeof(${t.reasonCounts}) = 'object'`),
    pgPolicy("generation_events_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.userId} = (select auth.uid())`,
    }),
  ],
).enableRLS();

// ---------------------------------------------------------------------------
// Feature 004: job matching (specs/004-job-matching/data-model.md).
//
// Preferences are the user's own (owner policies). Searches and found jobs
// are read by their owner and written only by the server, like 003's
// generation events: users must not erase their daily usage or insert jobs
// the AI never reviewed. The posting cache and source state hold public
// postings and robots.txt files: RLS on and no policies, server only. Server
// writes are the named adminDb functions in db/queries/jobs.ts and
// db/queries/job-postings.ts.
// ---------------------------------------------------------------------------

const roleKindList = sql.raw(`array[${ROLE_KINDS.map((k) => `'${k}'`).join(", ")}]::text[]`);
const httpsUrl = (column: AnyPgColumn): SQL => sql`${column} like 'https://%' and length(${column}) <= 2000`;

/** Select for the row's owner only; no insert, update or delete policy. */
function ownerReadPolicy(name: string, userId: AnyPgColumn) {
  return [pgPolicy(`${name}_select_own`, { for: "select", to: authenticatedRole, using: sql`${userId} = (select auth.uid())` })];
}

export const jobPreferences = pgTable(
  "job_preferences",
  {
    userId: ownerId().primaryKey(),
    location: text("location"),
    includeRemote: boolean("include_remote").notNull().default(true),
    remoteOnly: boolean("remote_only").notNull().default(false),
    roleKinds: text("role_kinds").array().notNull().default(sql`'{}'::text[]`),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("job_preferences_location_valid", sql`${t.location} = trim(${t.location}) and length(${t.location}) between 2 and 100`),
    check("job_preferences_role_kinds_valid", sql`${t.roleKinds} <@ ${roleKindList}`),
    ...ownerPolicies("job_preferences", t.userId),
  ],
).enableRLS();

export const jobSearches = pgTable(
  "job_searches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    status: text("status").notNull(),
    countsTowardLimit: boolean("counts_toward_limit").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    // Snapshot of the preferences used; the search terms; { source: "ok" | code }.
    preferences: jsonb("preferences").notNull().default(sql`'{}'::jsonb`),
    terms: jsonb("terms").notNull().default(sql`'[]'::jsonb`),
    sourceStatus: jsonb("source_status").notNull().default(sql`'{}'::jsonb`),
    candidatesFound: integer("candidates_found").notNull().default(0),
    reviewed: integer("reviewed").notNull().default(0),
    kept: integer("kept").notNull().default(0),
    rejected: integer("rejected").notNull().default(0),
    rounds: integer("rounds").notNull().default(0),
    aiReview: text("ai_review").notNull().default("complete"),
    model: text("model"),
  },
  (t) => [
    unique("job_searches_id_user_id_key").on(t.id, t.userId),
    index("job_searches_user_started_idx").on(t.userId, t.startedAt.desc()),
    check("job_searches_status_valid", sql`${t.status} in (${quotedList(SEARCH_STATUSES)})`),
    check("job_searches_ai_review_valid", sql`${t.aiReview} in (${quotedList(AI_REVIEW_STATES)})`),
    check(
      "job_searches_counts_valid",
      sql`${t.candidatesFound} >= 0 and ${t.reviewed} >= 0 and ${t.kept} >= 0 and ${t.rejected} >= 0 and ${t.rounds} >= 0`,
    ),
    ...ownerReadPolicy("job_searches", t.userId),
  ],
).enableRLS();

export const foundJobs = pgTable(
  "found_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    searchId: uuid("search_id").notNull(),
    rank: integer("rank").notNull(),
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    title: text("title").notNull(),
    company: text("company").notNull(),
    location: text("location"),
    remote: boolean("remote").notNull(),
    roleKind: text("role_kind"),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull(),
    url: text("url").notNull(),
    description: text("description").notNull(),
    codeScore: integer("code_score").notNull(),
    fit: integer("fit"),
    matchLevel: integer("match_level").notNull(),
    // [{ kind, id, label }]: profile items with the profile's own labels, never AI text.
    matches: jsonb("matches").notNull().default(sql`'[]'::jsonb`),
    gaps: jsonb("gaps").notNull().default(sql`'[]'::jsonb`),
    reason: text("reason"),
    reviewed: boolean("reviewed").notNull(),
  },
  (t) => [
    foreignKey({
      name: "found_jobs_search_fk",
      columns: [t.searchId, t.userId],
      foreignColumns: [jobSearches.id, jobSearches.userId],
    }).onDelete("cascade"),
    index("found_jobs_user_search_rank_idx").on(t.userId, t.searchId, t.rank),
    check("found_jobs_source_valid", sql`${t.source} in (${quotedList(JOB_SOURCES)})`),
    check("found_jobs_title_length", requiredLength(t.title, 300)),
    check("found_jobs_company_length", requiredLength(t.company, 200)),
    check("found_jobs_location_length", maxLength(t.location, 200)),
    check("found_jobs_role_kind_valid", sql`${t.roleKind} in (${quotedList(ROLE_KINDS)})`),
    check("found_jobs_url_https", httpsUrl(t.url)),
    check("found_jobs_description_length", requiredLength(t.description, 20000)),
    check("found_jobs_code_score_range", sql`${t.codeScore} between 0 and 100`),
    check("found_jobs_fit_range", sql`${t.fit} between 1 and 8`),
    check("found_jobs_match_level_range", sql`${t.matchLevel} between 0 and 100`),
    check("found_jobs_matches_array", sql`jsonb_typeof(${t.matches}) = 'array'`),
    check("found_jobs_gaps_array", sql`jsonb_typeof(${t.gaps}) = 'array' and jsonb_array_length(${t.gaps}) <= 4`),
    check("found_jobs_reason_length", maxLength(t.reason, 300)),
    ...ownerReadPolicy("found_jobs", t.userId),
  ],
).enableRLS();

// Jobs the user discarded from their results (feature 004 FR-030): never
// shown again by a search while the posting is listed. The owner adds and
// removes their own rows; rows go once the posting is over 30 days old, since
// a search can't return it after that (JOB_LIMITS.maxAgeDays).
export const discardedJobs = pgTable(
  "discarded_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    // The cross-source key (lib/jobs/dedupe.ts), so the same job from another source stays hidden too.
    dedupeKey: text("dedupe_key").notNull(),
    title: text("title").notNull(),
    company: text("company").notNull(),
    location: text("location"),
    remote: boolean("remote").notNull(),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull(),
    url: text("url").notNull(),
    discardedAt: timestamp("discarded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("discarded_jobs_user_posting_key").on(t.userId, t.source, t.externalId),
    check("discarded_jobs_source_valid", sql`${t.source} in (${quotedList(JOB_SOURCES)})`),
    check("discarded_jobs_external_id_length", requiredLength(t.externalId, 200)),
    check("discarded_jobs_dedupe_key_length", requiredLength(t.dedupeKey, 600)),
    check("discarded_jobs_title_length", requiredLength(t.title, 300)),
    check("discarded_jobs_company_length", requiredLength(t.company, 200)),
    check("discarded_jobs_location_length", maxLength(t.location, 200)),
    check("discarded_jobs_url_https", httpsUrl(t.url)),
    pgPolicy("discarded_jobs_select_own", { for: "select", to: authenticatedRole, using: sql`${t.userId} = (select auth.uid())` }),
    pgPolicy("discarded_jobs_insert_own", { for: "insert", to: authenticatedRole, withCheck: sql`${t.userId} = (select auth.uid())` }),
    pgPolicy("discarded_jobs_delete_own", { for: "delete", to: authenticatedRole, using: sql`${t.userId} = (select auth.uid())` }),
  ],
).enableRLS();

// Shared cache of public postings (research.md §R3). No policies: server only.
export const jobPostings = pgTable(
  "job_postings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull(),
    board: text("board"),
    externalId: text("external_id").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    title: text("title").notNull(),
    company: text("company").notNull(),
    location: text("location"),
    remote: boolean("remote").notNull(),
    roleKind: text("role_kind"),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull(),
    url: text("url").notNull(),
    description: text("description").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("job_postings_source_external_id_key").on(t.source, t.externalId),
    index("job_postings_posted_idx").on(t.postedAt.desc()),
    check("job_postings_source_valid", sql`${t.source} in (${quotedList(JOB_SOURCES)})`),
    check("job_postings_title_length", requiredLength(t.title, 300)),
    check("job_postings_company_length", requiredLength(t.company, 200)),
    check("job_postings_location_length", maxLength(t.location, 200)),
    check("job_postings_role_kind_valid", sql`${t.roleKind} in (${quotedList(ROLE_KINDS)})`),
    check("job_postings_url_https", httpsUrl(t.url)),
    check("job_postings_description_length", requiredLength(t.description, 20000)),
  ],
).enableRLS();

// Per source and board: last fetch and the cached robots.txt (research.md §R2, §R3). Server only.
export const jobSourceState = pgTable(
  "job_source_state",
  {
    source: text("source").notNull(),
    board: text("board").notNull().default(""),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    lastStatus: text("last_status"),
    robotsHost: text("robots_host").notNull(),
    robotsBody: text("robots_body"),
    robotsStatus: text("robots_status"),
    robotsFetchedAt: timestamp("robots_fetched_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ name: "job_source_state_pkey", columns: [t.source, t.board] }),
    check("job_source_state_source_valid", sql`${t.source} in (${quotedList(JOB_SOURCES)})`),
    check("job_source_state_robots_size", sql`octet_length(${t.robotsBody}) <= 512000`),
    check("job_source_state_robots_status_valid", sql`${t.robotsStatus} in ('ok', 'unavailable', 'unreachable')`),
  ],
).enableRLS();
