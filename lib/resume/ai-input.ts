import { monthTokens, numberTokens, union } from "./numbers";
import type { ResumeProfile } from "./profile";

// What the AI receives (research.md §R3, contracts/ai-interface.md §Input).
// Resume content only: never the name, contact details, links, user id or
// database ids. Items get short references (x1, p1, a1, d1, c1, s1) that the
// returned index maps back to ids. This is the only code that builds model
// input (FR-034).

/** `text` is the entry's own fields, which a bullet may draw terms from (FR-008a). */
export type EntryRefItem = { kind: "experience" | "project"; ref: string; id: string; tokens: Set<string>; text: string };
export type AccomplishmentRefItem = {
  kind: "accomplishment";
  ref: string;
  id: string;
  entryRef: string;
  text: string;
  tokens: Set<string>;
};
export type RefItem =
  | EntryRefItem
  | AccomplishmentRefItem
  | { kind: "education"; ref: string; id: string }
  | { kind: "course"; ref: string; id: string; educationRef: string }
  | { kind: "skill"; ref: string; id: string };

/**
 * Reference → item, plus the text terms may come from (FR-008a): the user's
 * skill names, allowed in any bullet, and the whole profile, allowed in the summary.
 */
export type RefIndex = Map<string, RefItem> & { skillText: string; profileText: string };

const month = (value: string | null) => (value ? value.slice(0, 7) : null);

export function buildAiInput(profile: ResumeProfile, jobDescription: string, today: Date = new Date()) {
  const index = Object.assign(new Map<string, RefItem>(), { skillText: "", profileText: "" }) as RefIndex;
  let a = 0;

  const skillRefs = new Map(profile.skills.map((skill, i) => [skill.id, `s${i + 1}`]));

  const accomplishmentsOf = (entryRef: string, items: { id: string; text: string }[]) =>
    items.map((item) => {
      const ref = `a${++a}`;
      index.set(ref, { kind: "accomplishment", ref, id: item.id, entryRef, text: item.text, tokens: numberTokens(item.text) });
      return { ref, text: item.text };
    });

  const experience = profile.experience.map((entry, i) => {
    const ref = `x${i + 1}`;
    const tokens = union(
      numberTokens(`${entry.title} ${entry.organization} ${entry.roleType ?? ""}`),
      monthTokens(entry.startMonth),
      monthTokens(entry.endMonth),
    );
    index.set(ref, { kind: "experience", ref, id: entry.id, tokens, text: [entry.title, entry.organization, entry.roleType].join(" ") });
    return {
      ref,
      title: entry.title,
      organization: entry.organization,
      roleType: entry.roleType,
      start: month(entry.startMonth),
      end: entry.isCurrent ? null : month(entry.endMonth),
      current: entry.isCurrent,
      accomplishments: [] as { ref: string; text: string }[],
      source: entry,
    };
  });
  const projects = profile.projects.map((entry, i) => {
    const ref = `p${i + 1}`;
    const tokens = union(
      numberTokens(`${entry.name} ${entry.role ?? ""}`),
      monthTokens(entry.startMonth),
      monthTokens(entry.endMonth),
    );
    index.set(ref, { kind: "project", ref, id: entry.id, tokens, text: [entry.name, entry.role].join(" ") });
    return { ref, entry };
  });

  // Accomplishments are numbered across experience first, then projects.
  for (const item of experience) item.accomplishments = accomplishmentsOf(item.ref, item.source.accomplishments);
  const projectJson = projects.map(({ ref, entry }) => ({
    ref,
    name: entry.name,
    role: entry.role,
    start: month(entry.startMonth),
    end: month(entry.endMonth),
    accomplishments: accomplishmentsOf(ref, entry.accomplishments),
    skills: entry.skillIds.map((id) => skillRefs.get(id)).filter((ref): ref is string => !!ref),
  }));

  let c = 0;
  const education = profile.education.map((entry, i) => {
    const ref = `d${i + 1}`;
    index.set(ref, { kind: "education", ref, id: entry.id });
    return {
      ref,
      school: entry.school,
      credential: entry.credential,
      field: entry.fieldOfStudy,
      start: month(entry.startMonth),
      end: month(entry.endMonth),
      gpa: entry.gpa,
      gpaScale: entry.gpaScale,
      honors: entry.honors,
      courses: entry.courses.map((course) => {
        const courseRef = `c${++c}`;
        index.set(courseRef, { kind: "course", ref: courseRef, id: course.id, educationRef: ref });
        return { ref: courseRef, title: course.title, term: course.term };
      }),
    };
  });

  const skills = profile.skills.map((skill) => {
    const ref = skillRefs.get(skill.id) as string;
    index.set(ref, { kind: "skill", ref, id: skill.id });
    return { ref, name: skill.name, category: skill.category };
  });

  const payload = {
    experience: experience.map((item) => ({
      ref: item.ref,
      title: item.title,
      organization: item.organization,
      roleType: item.roleType,
      start: item.start,
      end: item.end,
      current: item.current,
      accomplishments: item.accomplishments,
    })),
    projects: projectJson,
    education,
    skills,
    today: today.toISOString().slice(0, 7),
  };

  index.skillText = profile.skills.map((skill) => `${skill.name} ${skill.category ?? ""}`).join(" ");
  // Everything the payload says, so the summary may use any term of the profile.
  index.profileText = JSON.stringify(payload);

  const user = `<profile>\n${JSON.stringify(payload)}\n</profile>\n<job_description>\n${jobDescription}\n</job_description>`;
  return { user, index };
}

export type RejectedForRetry = { entry: string; text: string; sources: string[]; reasons: string[] };

/** The follow-up request asking for replacements of rejected bullets (contracts/ai-interface.md §Retry). */
export function buildRetryInput(firstUser: string, rejected: RejectedForRetry[]): string {
  return `${firstUser}\n<rejected>\n${JSON.stringify(rejected)}\n</rejected>\nRewrite only these bullets so they pass the rules. Return {"replacements":[{"entry":"x1","text":"…","sources":["a1"]}]}. Leave out any bullet you can't fix without adding facts.`;
}
