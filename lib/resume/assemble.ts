import type { RefIndex } from "./ai-input";
import type { ModelOutput } from "./output-schema";
import type { ResumeProfile } from "./profile";
import type { ResumeContent, ResumeEntry, SectionKey } from "./stored-schema";
import type { DraftBullet, DraftEntry } from "./verify";

// Turns the verified model output into the resume model (FR-010 to FR-013,
// FR-019, FR-020, FR-022, FR-023). Everything printed as a heading, date,
// GPA, skill name or course title comes from the profile; the model only
// chose it by reference.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const monthLabel = (value: string) => `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;

/** First day of the month `now` is in, as "YYYY-MM-DD". */
const thisMonth = (now: Date) => `${now.toISOString().slice(0, 7)}-01`;

/** "Jan 2025 – May 2026", "Sep 2025 – Present", "Aug 2023 – Expected May 2027" (FR-022). */
export function formatDates(
  { start, end, current, expected }: { start: string | null; end: string | null; current: boolean; expected: boolean },
  now: Date,
): string | undefined {
  const endLabel = current
    ? "Present"
    : end
      ? `${expected && end > thisMonth(now) ? "Expected " : ""}${monthLabel(end)}`
      : null;
  if (start && endLabel) return `${monthLabel(start)} – ${endLabel}`;
  return start ? monthLabel(start) : (endLabel ?? undefined);
}

/** FR-020: a current or recent student (in progress, or ended within 12 months) gets Education first. */
export function isRecentStudent(profile: ResumeProfile, now: Date): boolean {
  const month = thisMonth(now);
  const yearAgo = thisMonth(new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1)));
  return profile.education.some((entry) =>
    entry.endMonth === null ? entry.startMonth !== null : entry.endMonth > month || entry.endMonth >= yearAgo,
  );
}

const gpaLabel = (gpa: number, scale: number) => `${gpa}/${scale.toFixed(1)}`;

export type AssembleMeta = {
  /** Entry id → relevance rank from the model (1 = most relevant), for trimming (fit.ts). */
  ranks: Record<string, number>;
  /** Accomplishment ids that are evidence for a hard or required qualification: trimmed last. */
  protectedSources: string[];
  /** Courses the model chose, in its order (even when fewer than 4 were shown): added first when filling (fill.ts). */
  courseIds: string[];
  /** Whether Education comes first (FR-020), so filling can re-order sections it adds. */
  studentFirst: boolean;
};

export function assembleResume(input: {
  output: ModelOutput;
  entries: DraftEntry[];
  summary: DraftBullet[];
  index: RefIndex;
  profile: ResumeProfile;
  now: Date;
}): { content: ResumeContent; meta: AssembleMeta } {
  const { output, index, profile, now } = input;
  const idOf = (ref: string) => index.get(ref)?.id ?? "";
  const sourced = (bullet: DraftBullet) => ({ text: bullet.text.trim(), sources: bullet.sources.map(idOf) });
  const chosen = new Map(input.entries.map((entry) => [idOf(entry.ref), entry]));
  const ranks: Record<string, number> = {};

  const experience: ResumeEntry[] = profile.experience.flatMap((entry) => {
    const draft = chosen.get(entry.id);
    if (!draft) return [];
    ranks[entry.id] = draft.rank;
    return [
      {
        ...experienceEntry(entry, now),
        bullets: draft.bullets.map(sourced),
      },
    ];
  });

  const projects: ResumeEntry[] = projectsByDate(profile).flatMap((entry) => {
      const draft = chosen.get(entry.id);
      if (!draft) return [];
      ranks[entry.id] = draft.rank;
      return [{ ...projectEntry(entry, now), bullets: draft.bullets.map(sourced) }];
    });

  // Courses: the model's choice, valid references only, 4 to 8 or none (FR-012).
  const courseIds = [
    ...new Set(output.courses.filter((ref) => index.get(ref)?.kind === "course").map(idOf)),
  ].slice(0, 8);
  const shownCourses = new Set(courseIds.length >= 4 ? courseIds : []);
  const courseOrder = new Map(courseIds.map((id, i) => [id, i]));

  const education = profile.education.map((entry) => {
    const showGpa =
      entry.gpa !== null && entry.gpaScale !== null && (output.analysis.asksForGpa || entry.gpa / entry.gpaScale >= 0.75);
    const dates = formatDates({ start: entry.startMonth, end: entry.endMonth, current: false, expected: true }, now);
    return {
      id: entry.id,
      school: entry.school,
      credential: entry.credential,
      ...(entry.fieldOfStudy ? { fieldOfStudy: entry.fieldOfStudy } : {}),
      ...(dates ? { dates } : {}),
      ...(showGpa ? { gpa: gpaLabel(entry.gpa as number, entry.gpaScale as number) } : {}),
      ...(entry.honors ? { honors: entry.honors } : {}),
      courses: entry.courses
        .filter((course) => shownCourses.has(course.id))
        .sort((a, b) => (courseOrder.get(a.id) ?? 0) - (courseOrder.get(b.id) ?? 0))
        .map((course) => ({ id: course.id, title: course.title })),
    };
  });

  // Skills: the model's order, grouped by category in order of first appearance (FR-011).
  const skillById = new Map(profile.skills.map((skill) => [skill.id, skill]));
  const skills: ResumeContent["skills"] = [];
  for (const id of new Set(output.skills.filter((ref) => index.get(ref)?.kind === "skill").map(idOf))) {
    const skill = skillById.get(id);
    if (!skill) continue;
    let group = skills.find((g) => g.category === skill.category);
    if (!group) skills.push((group = { category: skill.category, items: [] }));
    group.items.push({ id: skill.id, name: skill.name });
  }

  const summary = input.summary.map(sourced);
  const content: ResumeContent = {
    sectionOrder: [],
    ...(summary.length > 0 ? { summary } : {}),
    experience,
    projects,
    education,
    skills,
  };
  const studentFirst = isRecentStudent(profile, now);
  content.sectionOrder = sectionOrder(content, studentFirst);

  const protectedSources = output.analysis.requirements
    .filter((req) => (req.kind === "hard" || req.kind === "required") && req.evidence !== "none")
    .flatMap((req) => req.refs.filter((ref) => index.get(ref)?.kind === "accomplishment").map(idOf));

  return { content, meta: { ranks, protectedSources: [...new Set(protectedSources)], courseIds, studentFirst } };
}

/** Projects newest first (FR-023); undated ones last, in the user's order. */
export function projectsByDate(profile: ResumeProfile): ResumeProfile["projects"] {
  const date = (p: ResumeProfile["projects"][number]) => p.endMonth ?? p.startMonth ?? "";
  return profile.projects
    .map((entry, position) => ({ entry, position }))
    .sort((a, b) => date(b.entry).localeCompare(date(a.entry)) || a.position - b.position)
    .map(({ entry }) => entry);
}

/** An experience entry's heading, subheading and dates, as printed (FR-010, FR-021a). */
export function experienceEntry(entry: ResumeProfile["experience"][number], now: Date): Omit<ResumeEntry, "bullets"> {
  return {
    id: entry.id,
    heading: entry.title,
    subheading: entry.organization,
    dates: formatDates({ start: entry.startMonth, end: entry.endMonth, current: entry.isCurrent, expected: false }, now),
  };
}

/** A project's heading, subheading and dates, as printed (FR-010, FR-021a). */
export function projectEntry(entry: ResumeProfile["projects"][number], now: Date): Omit<ResumeEntry, "bullets"> {
  const dates = formatDates({ start: entry.startMonth, end: entry.endMonth, current: false, expected: false }, now);
  return { id: entry.id, heading: entry.name, ...(entry.role ? { subheading: entry.role } : {}), ...(dates ? { dates } : {}) };
}

/** FR-019, FR-020: the order for this kind of user, without empty sections. */
export function sectionOrder(content: ResumeContent, studentFirst: boolean): SectionKey[] {
  const base: SectionKey[] = studentFirst
    ? ["summary", "education", "experience", "projects", "skills"]
    : ["summary", "experience", "projects", "education", "skills"];
  const filled: Record<SectionKey, boolean> = {
    summary: (content.summary?.length ?? 0) > 0,
    experience: content.experience.length > 0,
    projects: content.projects.length > 0,
    education: content.education.length > 0,
    skills: content.skills.length > 0,
  };
  return base.filter((key) => filled[key]);
}
