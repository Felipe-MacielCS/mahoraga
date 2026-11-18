import { describe, expect, it } from "vitest";
import { fingerprintsFor, isOutOfDate } from "@/lib/resume/fingerprint";
import type { ResumeProfile } from "@/lib/resume/profile";
import type { ResumeContent } from "@/lib/resume/stored-schema";
import { profileFromFixture } from "../helpers/resume-profile";

// research.md §R8, data-model.md "Fingerprinted fields", FR-031a, FR-031c.

function contentFor(profile: ResumeProfile): ResumeContent {
  const exp = profile.experience[1];
  const proj = profile.projects[0];
  const edu = profile.education[0];
  return {
    sectionOrder: ["summary", "education", "experience", "projects", "skills"],
    summary: [{ text: "Summary", sources: [exp.accomplishments[0].id, proj.accomplishments[0].id] }],
    experience: [{ id: exp.id, heading: exp.title, bullets: [{ text: "Bullet", sources: [exp.accomplishments[0].id] }] }],
    projects: [{ id: proj.id, heading: proj.name, bullets: [{ text: "Bullet", sources: [proj.accomplishments[1].id] }] }],
    education: [{ id: edu.id, school: edu.school, credential: edu.credential, courses: [{ id: edu.courses[0].id, title: edu.courses[0].title }] }],
    skills: [{ category: "Languages", items: [{ id: profile.skills[0].id, name: profile.skills[0].name }] }],
  };
}

describe("fingerprints", () => {
  const original = profileFromFixture("student");
  const stored = fingerprintsFor(contentFor(original), original);

  it("covers every item the resume shows", () => {
    expect(Object.keys(stored).sort()).toEqual(
      [
        `experience:${original.experience[1].id}`,
        `accomplishment:${original.experience[1].accomplishments[0].id}`,
        `project:${original.projects[0].id}`,
        `accomplishment:${original.projects[0].accomplishments[0].id}`,
        `accomplishment:${original.projects[0].accomplishments[1].id}`,
        `education:${original.education[0].id}`,
        `course:${original.education[0].courses[0].id}`,
        `skill:${original.skills[0].id}`,
      ].sort(),
    );
    expect(Object.values(stored).every((hash) => /^[0-9a-f]{64}$/.test(hash))).toBe(true);
  });

  it("is up to date for the same profile", () => {
    expect(isOutOfDate(stored, profileFromFixture("student"))).toBe(false);
  });

  const edits: Array<[string, (p: ResumeProfile) => void]> = [
    ["experience title", (p) => void (p.experience[1].title = "Changed")],
    ["experience organization", (p) => void (p.experience[1].organization = "Changed")],
    ["experience role type", (p) => void (p.experience[1].roleType = "Changed")],
    ["experience end month", (p) => void (p.experience[1].endMonth = "2025-09-01")],
    ["experience current flag", (p) => void (p.experience[1].isCurrent = true)],
    ["project name", (p) => void (p.projects[0].name = "Changed")],
    ["project role", (p) => void (p.projects[0].role = "Changed")],
    ["accomplishment text", (p) => void (p.experience[1].accomplishments[0].text = "Changed")],
    ["education GPA", (p) => void (p.education[0].gpa = 3.9)],
    ["education honors", (p) => void (p.education[0].honors = "Changed")],
    ["course title", (p) => void (p.education[0].courses[0].title = "Changed")],
    ["skill name", (p) => void (p.skills[0].name = "Changed")],
    ["skill category", (p) => void (p.skills[0].category = "Changed")],
    ["deleted accomplishment", (p) => void p.experience[1].accomplishments.shift()],
    ["deleted project", (p) => void p.projects.shift()],
  ];

  it.each(edits)("goes out of date after changing the %s", (_name, edit) => {
    const profile = profileFromFixture("student");
    edit(profile);
    expect(isOutOfDate(stored, profile)).toBe(true);
  });

  const harmless: Array<[string, (p: ResumeProfile) => void]> = [
    ["order of projects", (p) => void p.projects.reverse()],
    ["order of skills", (p) => void p.skills.reverse()],
    ["contact details", (p) => void (p.contact = { ...p.contact!, phone: "(555) 010-0100" })],
    ["an item the resume doesn't show", (p) => void (p.experience[0].title = "Changed")],
  ];

  it.each(harmless)("stays up to date after changing the %s", (_name, edit) => {
    const profile = profileFromFixture("student");
    edit(profile);
    expect(isOutOfDate(stored, profile)).toBe(false);
  });
});
