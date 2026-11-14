import type { Course } from "@/db/queries/transcript";
import type { EducationEntry, ExperienceEntry, ProjectEntry } from "@/db/queries/entries";
import { toMonthInput } from "@/lib/profile/format";
import type { DraftValues } from "@/lib/profile/schemas";

// Form values for each entry form, built from the saved entry (or blank for a
// new one), and the draft laid over them. Plain strings, booleans and string
// lists, so the values can be auto-saved as a draft as they are (FR-012c).
// Imports are types only, so client components can use this module.

export type ExperienceValues = {
  title: string;
  organization: string;
  roleType: string;
  startMonth: string;
  endMonth: string;
  isCurrent: boolean;
  accomplishmentIds: string[];
  accomplishmentTexts: string[];
};

export type EducationValues = {
  school: string;
  credential: string;
  fieldOfStudy: string;
  startMonth: string;
  endMonth: string;
  gpa: string;
  gpaScale: string;
  honors: string;
};

export type ProjectValues = {
  name: string;
  role: string;
  startMonth: string;
  endMonth: string;
  url: string;
  skills: string[];
  accomplishmentIds: string[];
  accomplishmentTexts: string[];
};

export type CourseValues = {
  educationId: string;
  code: string;
  title: string;
  term: string;
  grade: string;
  credits: string;
};

export function experienceValues(entry: ExperienceEntry | null): ExperienceValues {
  return {
    title: entry?.title ?? "",
    organization: entry?.organization ?? "",
    roleType: entry?.roleType ?? "",
    startMonth: toMonthInput(entry?.startMonth),
    endMonth: toMonthInput(entry?.endMonth),
    isCurrent: entry?.isCurrent ?? false,
    accomplishmentIds: entry ? entry.accomplishments.map((a) => a.id) : [""],
    accomplishmentTexts: entry ? entry.accomplishments.map((a) => a.text) : [""],
  };
}

export function educationValues(entry: EducationEntry | null): EducationValues {
  return {
    school: entry?.school ?? "",
    credential: entry?.credential ?? "",
    fieldOfStudy: entry?.fieldOfStudy ?? "",
    startMonth: toMonthInput(entry?.startMonth),
    endMonth: toMonthInput(entry?.endMonth),
    gpa: entry?.gpa != null ? entry.gpa.toFixed(2) : "",
    gpaScale: entry?.gpaScale != null ? entry.gpaScale.toFixed(1) : "",
    honors: entry?.honors ?? "",
  };
}

export function projectValues(entry: ProjectEntry | null): ProjectValues {
  return {
    name: entry?.name ?? "",
    role: entry?.role ?? "",
    startMonth: toMonthInput(entry?.startMonth),
    endMonth: toMonthInput(entry?.endMonth),
    url: entry?.url ?? "",
    skills: entry?.skills ?? [],
    accomplishmentIds: entry ? entry.accomplishments.map((a) => a.id) : [""],
    accomplishmentTexts: entry ? entry.accomplishments.map((a) => a.text) : [""],
  };
}

export function courseValues(entry: Course | null, defaultEducationId = ""): CourseValues {
  return {
    educationId: entry?.educationId ?? defaultEducationId,
    code: entry?.code ?? "",
    title: entry?.title ?? "",
    term: entry?.term ?? "",
    grade: entry?.grade ?? "",
    credits: entry?.credits != null ? String(entry.credits) : "",
  };
}

/** Each draft value that has the same type as the saved one replaces it. */
export function mergeDraft<V extends DraftValues>(saved: V, draft: DraftValues | null): V {
  if (!draft) return saved;
  const merged: DraftValues = { ...saved };
  for (const key of Object.keys(saved)) {
    const value = draft[key];
    const current = saved[key];
    if (value === undefined) continue;
    if (Array.isArray(current) ? Array.isArray(value) : typeof value === typeof current) merged[key] = value;
  }
  return merged as V;
}
