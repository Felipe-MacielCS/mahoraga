import type { ResumeProfile } from "@/lib/resume/profile";
import type { MatchPreferences } from "./candidates";
import { JOB_LIMITS } from "./constants";
import type { CachedPosting } from "./types";

// What the job review sends to the AI (contracts/job-review.md §Input, FR-005).
// The only code that builds it. Skills, role titles and types, project names
// and roles, credential and field of study, and the preferences: never the
// name, contact details, links, user id, database ids or accomplishment text.
// Every item gets a short ref that the returned index maps back.

export type MatchKind = "skill" | "experience" | "project" | "education";
export type ProfileMatch = { kind: MatchKind; id: string; label: string };

export type ReviewIndex = {
  /** Profile ref (s1, x1, p1, d1) → the item, with the profile's own label. */
  profile: Map<string, ProfileMatch>;
  /** Candidate ref (j1…) → candidate id. */
  candidates: Map<string, string>;
};

export function educationLabel(entry: { credential: string; fieldOfStudy: string | null }): string {
  return entry.fieldOfStudy ? `${entry.credential}, ${entry.fieldOfStudy}` : entry.credential;
}

export function buildReviewInput(
  profile: Pick<ResumeProfile, "skills" | "experience" | "projects" | "education">,
  preferences: MatchPreferences,
  candidates: readonly Pick<CachedPosting, "id" | "title" | "company" | "location" | "remote" | "roleKind" | "description">[],
  now: Date,
): { user: string; index: ReviewIndex } {
  const index: ReviewIndex = { profile: new Map(), candidates: new Map() };
  const skillRef = new Map<string, string>();

  const skills = profile.skills.map((skill, i) => {
    const ref = `s${i + 1}`;
    skillRef.set(skill.id, ref);
    index.profile.set(ref, { kind: "skill", id: skill.id, label: skill.name });
    return { ref, name: skill.name, category: skill.category };
  });
  const experience = profile.experience.map((entry, i) => {
    const ref = `x${i + 1}`;
    index.profile.set(ref, { kind: "experience", id: entry.id, label: entry.title });
    return { ref, title: entry.title, roleType: entry.roleType };
  });
  const projects = profile.projects.map((entry, i) => {
    const ref = `p${i + 1}`;
    index.profile.set(ref, { kind: "project", id: entry.id, label: entry.name });
    return { ref, name: entry.name, role: entry.role, skills: entry.skillIds.map((id) => skillRef.get(id)).filter(Boolean) };
  });
  const today = now.toISOString().slice(0, 10);
  const education = profile.education.map((entry, i) => {
    const ref = `d${i + 1}`;
    index.profile.set(ref, { kind: "education", id: entry.id, label: educationLabel(entry) });
    return { ref, credential: entry.credential, field: entry.fieldOfStudy, inProgress: entry.endMonth === null || entry.endMonth > today };
  });

  const list = candidates.map((candidate, i) => {
    const ref = `j${i + 1}`;
    index.candidates.set(ref, candidate.id);
    return {
      ref,
      title: candidate.title,
      company: candidate.company,
      location: candidate.location,
      remote: candidate.remote,
      roleKind: candidate.roleKind,
      description: reviewExcerpt(candidate.description),
    };
  });

  const profileJson = JSON.stringify({
    skills,
    experience,
    projects,
    education,
    preferences: {
      location: preferences.remoteOnly ? null : preferences.location,
      includeRemote: preferences.includeRemote,
      remoteOnly: preferences.remoteOnly,
      roleKinds: preferences.roleKinds,
    },
  });
  const user = `<profile>\n${profileJson}\n</profile>\n<candidates>\n${JSON.stringify(list)}\n</candidates>`;
  return { user, index };
}

/** Where a posting's requirements usually start: "Requirements", "What you'll bring", "Qualifications"... */
const REQUIREMENTS_HEADING =
  /^.{0,60}\b(requirements|qualifications|what you(?:'|’)?ll (?:need|bring)|what you bring|what we(?:'|’)?re looking for|you (?:have|bring|should have)|about you|who you are|skills|must[- ]haves?|your profile|ihr profil|dein profil)\b.{0,40}$/im;

/**
 * The part of a posting the AI reads, at most JOB_LIMITS.reviewExcerpt
 * characters: from the requirements heading when there is one (the opening is
 * usually about the company), otherwise from the start. Short excerpts keep a
 * round of 10 within the provider's per-minute token limit.
 */
export function reviewExcerpt(description: string): string {
  const max = JOB_LIMITS.reviewExcerpt;
  if (description.length <= max) return description;
  const heading = REQUIREMENTS_HEADING.exec(description);
  const start = heading && heading.index > 0 ? heading.index : 0;
  return description.slice(start, start + max).trim();
}
