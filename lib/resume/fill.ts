import { getDocumentProxy } from "unpdf";
import type { RefIndex } from "./ai-input";
import { type AssembleMeta, experienceEntry, projectEntry, projectsByDate, sectionOrder } from "./assemble";
import { RESUME_LAYOUT, type ScaleStep } from "./pdf/layout";
import { renderResumePdf } from "./pdf/render";
import type { ResumeContact, ResumeProfile } from "./profile";
import type { ResumeContent, ResumeEntry } from "./stored-schema";
import { openingVerb, verifyEntries } from "./verify";

// Filling the page (FR-016a, FR-025a, research.md §R14). After trimming,
// while the page is under 90% full, add more of the user's own content in
// this order, keeping each addition only if the resume still fits one page:
// unused accomplishments of shown entries, entries the model left out (two
// accomplishments each), courses, the remaining skills; then step the type
// scale up. Accomplishments go in as written in the profile and must pass
// the same checks as any bullet. Nothing is ever invented.

export const TARGET_FILL = 0.9;
const MAX_BULLETS = 6;
const MAX_COURSES = 8;

export type Measured = { pages: number; fill: number };
type Measure = (content: ResumeContent) => Promise<Measured>;

export type FillStep =
  | { kind: "bullet"; entryId: string; accomplishmentId: string }
  | { kind: "entry"; entryId: string }
  | { kind: "course"; courseIds: string[] }
  | { kind: "skill"; skillId: string }
  | { kind: "scale"; scale: ScaleStep };

/** Pages, and how far down the first page the last line of text sits (0 to 1). */
export async function measureFill(content: ResumeContent, contact: ResumeContact): Promise<Measured> {
  const pdf = await getDocumentProxy(new Uint8Array(await renderResumePdf(content, contact)));
  if (pdf.numPages > 1) return { pages: pdf.numPages, fill: 1 };
  const page = await pdf.getPage(1);
  const { height } = page.getViewport({ scale: 1 });
  const text = await page.getTextContent();
  const ys = text.items.flatMap((item) => ("str" in item && item.str.trim() ? [item.transform[5] as number] : []));
  const lowest = Math.min(...ys);
  const usable = height - 2 * RESUME_LAYOUT.margin;
  return { pages: 1, fill: Math.max(0, Math.min(1, (height - RESUME_LAYOUT.margin - lowest) / usable)) };
}

type Input = {
  content: ResumeContent;
  meta: AssembleMeta;
  profile: ResumeProfile;
  index: RefIndex;
  now: Date;
  measure: Measure;
};

export async function fillPage({ content, meta, profile, index, now, measure }: Input) {
  let current = content;
  let measured = await measure(current);
  const added: FillStep[] = [];
  const refOf = new Map([...index.values()].map((item) => [item.id, item.ref]));

  /** Applies a change and keeps it only if the resume still fits one page. True when kept. */
  const attempt = async (step: FillStep, change: (c: ResumeContent) => ResumeContent): Promise<boolean> => {
    const next = change(structuredClone(current));
    const result = await measure(next);
    if (result.pages > 1) return false;
    current = next;
    measured = result;
    added.push(step);
    return true;
  };
  const full = () => measured.fill >= TARGET_FILL;

  /** An accomplishment as a bullet, if it passes the checks given what the resume already says. */
  const asBullet = (entryId: string, item: { id: string; text: string }) => {
    const entryRef = refOf.get(entryId);
    const ref = refOf.get(item.id);
    if (!entryRef || !ref) return null;
    const counts = new Map<string, number>();
    for (const b of allBullets(current)) counts.set(openingVerb(b.text), (counts.get(openingVerb(b.text)) ?? 0) + 1);
    const checked = verifyEntries([{ ref: entryRef, rank: 1, bullets: [{ text: item.text, sources: [ref] }] }], index, counts);
    return checked.rejected.length === 0 ? { text: item.text, sources: [item.id] } : null;
  };

  // 1. Unused accomplishments of the shown entries, most relevant entries first.
  if (!full()) {
    const shown = [...current.experience, ...current.projects].sort((a, b) => (meta.ranks[a.id] ?? 99) - (meta.ranks[b.id] ?? 99));
    for (const entry of shown) {
      for (const item of accomplishmentsOf(profile, entry.id)) {
        if (full()) break;
        const live = findEntry(current, entry.id);
        if (!live || live.bullets.length >= MAX_BULLETS || usedSources(current).has(item.id)) continue;
        const bullet = asBullet(entry.id, item);
        if (!bullet) continue;
        await attempt({ kind: "bullet", entryId: entry.id, accomplishmentId: item.id }, (c) => {
          findEntry(c, entry.id)?.bullets.push(bullet);
          return c;
        });
      }
    }
  }

  // 2. Entries the model left out, with up to two of their accomplishments.
  if (!full()) {
    const candidates = [
      ...profile.experience.map((e) => ({ id: e.id, kind: "experience" as const, base: experienceEntry(e, now), items: e.accomplishments })),
      ...projectsByDate(profile).map((p) => ({ id: p.id, kind: "projects" as const, base: projectEntry(p, now), items: p.accomplishments })),
    ];
    for (const candidate of candidates) {
      if (full()) break;
      if (findEntry(current, candidate.id)) continue;
      const bullets = candidate.items.slice(0, 2).flatMap((item) => asBullet(candidate.id, item) ?? []);
      if (bullets.length === 0) continue;
      await attempt({ kind: "entry", entryId: candidate.id }, (c) => {
        c[candidate.kind].push({ ...candidate.base, bullets });
        c[candidate.kind] = inProfileOrder(c[candidate.kind], profile, candidate.kind);
        c.sectionOrder = sectionOrder(c, meta.studentFirst);
        return c;
      });
    }
  }

  // 3. Courses up to 8: the model's choices first, then the rest of the transcript (FR-012).
  if (!full()) {
    const allCourses = profile.education.flatMap((e) => e.courses.map((course) => ({ ...course, educationId: e.id })));
    const order = [...new Set([...meta.courseIds, ...allCourses.map((course) => course.id)])];
    for (;;) {
      if (full()) break;
      const shownIds = new Set(current.education.flatMap((e) => e.courses.map((course) => course.id)));
      if (shownIds.size >= MAX_COURSES) break;
      // A coursework line needs at least 4 courses (FR-012).
      const take = order.filter((id) => !shownIds.has(id)).slice(0, shownIds.size === 0 ? 4 : 1);
      if (take.length === 0 || (shownIds.size === 0 && take.length < 4)) break;
      const kept = await attempt({ kind: "course", courseIds: take }, (c) => {
        for (const id of take) {
          const course = allCourses.find((x) => x.id === id);
          c.education.find((e) => e.id === course?.educationId)?.courses.push({ id, title: course?.title ?? "" });
        }
        return c;
      });
      // Courses only get longer from here, so the first one that doesn't fit ends this step.
      if (!kept) break;
    }
  }

  // 4. The remaining skills, each in its category (FR-011).
  if (!full()) {
    for (const skill of profile.skills) {
      if (full()) break;
      if (current.skills.some((g) => g.items.some((item) => item.id === skill.id))) continue;
      await attempt({ kind: "skill", skillId: skill.id }, (c) => {
        let group = c.skills.find((g) => g.category === skill.category);
        if (!group) c.skills.push((group = { category: skill.category, items: [] }));
        group.items.push({ id: skill.id, name: skill.name });
        c.sectionOrder = sectionOrder(c, meta.studentFirst);
        return c;
      });
    }
  }

  // 5. Only then, slightly larger text and spacing (FR-018: at most 11 pt).
  for (const scale of [1, 2] as const) {
    if (full()) break;
    const fits = await measure({ ...current, layout: { scale } });
    if (fits.pages > 1) break;
    current = { ...current, layout: { scale } };
    measured = fits;
    added.push({ kind: "scale", scale });
  }

  return { content: current, added, fill: measured.fill, pageNotFull: measured.fill < TARGET_FILL };
}

function allBullets(content: ResumeContent) {
  return [...content.experience, ...content.projects].flatMap((entry) => entry.bullets);
}

function usedSources(content: ResumeContent): Set<string> {
  const used = new Set<string>();
  for (const bullet of [...allBullets(content), ...(content.summary ?? [])]) bullet.sources.forEach((id) => used.add(id));
  return used;
}

function findEntry(content: ResumeContent, id: string): ResumeEntry | undefined {
  return [...content.experience, ...content.projects].find((entry) => entry.id === id);
}

function accomplishmentsOf(profile: ResumeProfile, entryId: string) {
  return [...profile.experience, ...profile.projects].find((entry) => entry.id === entryId)?.accomplishments ?? [];
}

/** Keeps a section in the order assemble.ts uses (FR-023). */
function inProfileOrder(entries: ResumeEntry[], profile: ResumeProfile, kind: "experience" | "projects"): ResumeEntry[] {
  const order = (kind === "experience" ? profile.experience : projectsByDate(profile)).map((entry) => entry.id);
  return [...entries].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
