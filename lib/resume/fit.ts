import type { AssembleMeta } from "./assemble";
import type { ResumeContent, ResumeEntry, SectionKey } from "./stored-schema";

// One page (FR-016, research.md §R6): while the rendered PDF is longer than a
// page, remove the least relevant content, in this order: coursework, the
// summary, the lowest-ranked bullet of the lowest-ranked entry that still has
// more than one, then the lowest-ranked whole entry. Evidence for a hard or
// required qualification goes last. Text size and margins never change.

export type TrimStep =
  | { kind: "courses" }
  | { kind: "summary" }
  | { kind: "bullet"; entryId: string; text: string; sources: string[] }
  | { kind: "entry"; entryId: string };

type Measure = (content: ResumeContent) => Promise<number>;

function entriesByLowestRank(content: ResumeContent, meta: AssembleMeta): ResumeEntry[] {
  return [...content.experience, ...content.projects].sort(
    (a, b) => (meta.ranks[b.id] ?? Infinity) - (meta.ranks[a.id] ?? Infinity),
  );
}

function nextStep(content: ResumeContent, meta: AssembleMeta): TrimStep | null {
  if (content.education.some((entry) => entry.courses.length > 0)) return { kind: "courses" };
  if ((content.summary?.length ?? 0) > 0) return { kind: "summary" };

  const isProtected = (sources: string[]) => sources.some((id) => meta.protectedSources.includes(id));
  const entries = entriesByLowestRank(content, meta);
  const bulletStep = (allowProtected: boolean): TrimStep | null => {
    for (const entry of entries) {
      if (entry.bullets.length <= 1) continue;
      for (let i = entry.bullets.length - 1; i >= 0; i--) {
        const bullet = entry.bullets[i];
        if (allowProtected || !isProtected(bullet.sources)) {
          return { kind: "bullet", entryId: entry.id, text: bullet.text, sources: bullet.sources };
        }
      }
    }
    return null;
  };
  const entryStep = (allowProtected: boolean): TrimStep | null => {
    const entry = entries.find((e) => allowProtected || !e.bullets.some((b) => isProtected(b.sources)));
    return entry ? { kind: "entry", entryId: entry.id } : null;
  };
  return bulletStep(false) ?? entryStep(false) ?? bulletStep(true) ?? entryStep(true);
}

function apply(content: ResumeContent, step: TrimStep): ResumeContent {
  const next = structuredClone(content);
  if (step.kind === "courses") next.education = next.education.map((entry) => ({ ...entry, courses: [] }));
  if (step.kind === "summary") delete next.summary;
  if (step.kind === "bullet") {
    for (const entry of [...next.experience, ...next.projects]) {
      if (entry.id !== step.entryId) continue;
      const i = entry.bullets.findLastIndex((b) => b.text === step.text);
      if (i >= 0) entry.bullets.splice(i, 1);
    }
  }
  if (step.kind === "entry") {
    next.experience = next.experience.filter((entry) => entry.id !== step.entryId);
    next.projects = next.projects.filter((entry) => entry.id !== step.entryId);
  }
  const filled: Record<SectionKey, boolean> = {
    summary: (next.summary?.length ?? 0) > 0,
    experience: next.experience.length > 0,
    projects: next.projects.length > 0,
    education: next.education.length > 0,
    skills: next.skills.length > 0,
  };
  next.sectionOrder = next.sectionOrder.filter((key) => filled[key]);
  return next;
}

export async function fitToOnePage(
  content: ResumeContent,
  meta: AssembleMeta,
  measure: Measure,
): Promise<{ content: ResumeContent; removed: TrimStep[] }> {
  let current = content;
  const removed: TrimStep[] = [];
  while ((await measure(current)) > 1) {
    const step = nextStep(current, meta);
    if (!step) break;
    current = apply(current, step);
    removed.push(step);
  }
  return { content: current, removed };
}
