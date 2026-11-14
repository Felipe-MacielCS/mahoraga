import { createHash } from "node:crypto";
import type { ResumeProfile } from "./profile";
import type { Fingerprints, ResumeContent } from "./stored-schema";

// Out-of-date detection (research.md §R8, FR-031a, FR-031c). A resume stores a
// hash of the fields it prints from each profile item; when any of those items
// is gone or prints differently, the resume is out of date. Positions,
// timestamps and contact details are never hashed.

type Kind = "experience" | "project" | "accomplishment" | "education" | "course" | "skill";

const hash = (fields: unknown[]) => createHash("sha256").update(JSON.stringify(fields)).digest("hex");

/** Every fingerprintable item in the profile: "<kind>:<id>" → its hashed fields (data-model.md). */
function currentHashes(profile: ResumeProfile): Map<string, string> {
  const out = new Map<string, string>();
  const put = (kind: Kind, id: string, fields: unknown[]) => out.set(`${kind}:${id}`, hash(fields));
  for (const e of profile.experience) {
    put("experience", e.id, [e.title, e.organization, e.roleType, e.startMonth, e.endMonth, e.isCurrent]);
    for (const a of e.accomplishments) put("accomplishment", a.id, [a.text, e.id]);
  }
  for (const p of profile.projects) {
    put("project", p.id, [p.name, p.role, p.startMonth, p.endMonth]);
    for (const a of p.accomplishments) put("accomplishment", a.id, [a.text, p.id]);
  }
  for (const d of profile.education) {
    put("education", d.id, [d.school, d.credential, d.fieldOfStudy, d.startMonth, d.endMonth, d.gpa, d.gpaScale, d.honors]);
    for (const c of d.courses) put("course", c.id, [c.title, d.id]);
  }
  for (const s of profile.skills) put("skill", s.id, [s.name, s.category]);
  return out;
}

/** The keys of every profile item a resume shows. */
function shownKeys(content: ResumeContent): string[] {
  const keys = new Set<string>();
  const sourced = (items: { sources: string[] }[] | undefined) =>
    items?.forEach((item) => item.sources.forEach((id) => keys.add(`accomplishment:${id}`)));
  sourced(content.summary);
  for (const e of content.experience) {
    keys.add(`experience:${e.id}`);
    sourced(e.bullets);
  }
  for (const p of content.projects) {
    keys.add(`project:${p.id}`);
    sourced(p.bullets);
  }
  for (const d of content.education) {
    keys.add(`education:${d.id}`);
    d.courses.forEach((c) => keys.add(`course:${c.id}`));
  }
  for (const group of content.skills) group.items.forEach((s) => keys.add(`skill:${s.id}`));
  return [...keys];
}

export function fingerprintsFor(content: ResumeContent, profile: ResumeProfile): Fingerprints {
  const current = currentHashes(profile);
  const out: Fingerprints = {};
  for (const key of shownKeys(content)) {
    const value = current.get(key);
    // Content is assembled from this profile, so every key exists; a missing
    // one is a bug, and storing nothing would hide it from the check.
    if (!value) throw new Error(`fingerprintsFor: ${key.split(":")[0]} not in profile`);
    out[key] = value;
  }
  return out;
}

export function isOutOfDate(stored: Fingerprints, profile: ResumeProfile): boolean {
  const current = currentHashes(profile);
  return Object.entries(stored).some(([key, value]) => current.get(key) !== value);
}
