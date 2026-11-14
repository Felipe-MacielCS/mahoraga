// The profile as the resume pipeline sees it (feature 002's data, loaded by
// db/queries/resume-profile.ts). Lists are already in display order:
// experience current first then most recent; projects and skills by the
// user's order; education in progress first then most recent; courses by
// term then title. Months are "YYYY-MM-DD" strings for the first of a month.

export type ResumeProfile = {
  setupComplete: boolean;
  contact: ResumeContact | null;
  experience: ExperienceItem[];
  projects: ProjectItem[];
  education: EducationItem[];
  skills: SkillItem[];
};

export type ResumeContact = {
  fullName: string;
  preferredName: string | null;
  contactEmail: string;
  phone: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  websiteUrl: string | null;
};

export type AccomplishmentItem = { id: string; text: string };

export type ExperienceItem = {
  id: string;
  title: string;
  organization: string;
  roleType: string | null;
  startMonth: string;
  endMonth: string | null;
  isCurrent: boolean;
  accomplishments: AccomplishmentItem[];
};

export type ProjectItem = {
  id: string;
  name: string;
  role: string | null;
  startMonth: string | null;
  endMonth: string | null;
  url: string | null;
  accomplishments: AccomplishmentItem[];
  skillIds: string[];
};

export type CourseItem = { id: string; title: string; term: string };

export type EducationItem = {
  id: string;
  school: string;
  credential: string;
  fieldOfStudy: string | null;
  startMonth: string | null;
  endMonth: string | null;
  gpa: number | null;
  gpaScale: number | null;
  honors: string | null;
  courses: CourseItem[];
};

export type SkillItem = { id: string; name: string; category: string | null };

/** The name printed on resumes and in file names (002 FR-007). */
export function displayName(contact: ResumeContact): string {
  return contact.preferredName?.trim() || contact.fullName;
}

/** True when the profile has something to build bullets from (FR-002). */
export function hasAccomplishments(profile: ResumeProfile): boolean {
  return [...profile.experience, ...profile.projects].some((entry) => entry.accomplishments.length > 0);
}
