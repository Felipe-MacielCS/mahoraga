import { readFileSync } from "node:fs";
import path from "node:path";
import { compareTerms } from "@/lib/profile/terms";
import type { ResumeProfile } from "@/lib/resume/profile";

// Turns a fake profile fixture (tests/fixtures/tailoring/profiles) into the
// pipeline's ResumeProfile with predictable ids, for unit tests. The fixtures
// are already in display order. All content is invented (Constitution V).

type FixtureEntry = { accomplishments: string[] };

export type ProfileName = "student" | "experienced" | "full";

export type ProfileFixture = {
  contact: ResumeProfile["contact"];
  experience: (FixtureEntry & {
    title: string;
    organization: string;
    roleType: string | null;
    startMonth: string;
    endMonth: string | null;
    isCurrent: boolean;
  })[];
  projects: (FixtureEntry & {
    name: string;
    role: string | null;
    startMonth: string | null;
    endMonth: string | null;
    url: string | null;
    skills: string[];
  })[];
  education: {
    school: string;
    credential: string;
    fieldOfStudy: string | null;
    startMonth: string | null;
    endMonth: string | null;
    gpa: number | null;
    gpaScale: number | null;
    honors: string | null;
    courses: { code: string | null; title: string; term: string; grade: string | null; credits: number | null }[];
  }[];
  skills: { name: string; category: string | null }[];
};

export function readProfileFixture(name: ProfileName): ProfileFixture {
  return JSON.parse(readFileSync(path.join("tests", "fixtures", "tailoring", "profiles", `${name}.json`), "utf8"));
}

export function readAnswer(name: string): unknown {
  return JSON.parse(readFileSync(path.join("tests", "fixtures", "tailoring", "answers", `${name}.json`), "utf8"));
}

export function readJob(name: string): string {
  return readFileSync(path.join("tests", "fixtures", "tailoring", "jobs", `${name}.txt`), "utf8");
}

/** A valid v4 UUID that encodes a counter, so failures are easy to read. */
export function testUuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

export function profileFromFixture(name: ProfileName): ResumeProfile {
  const fixture = readProfileFixture(name);
  let n = 0;
  const id = () => testUuid(++n);
  const skills = fixture.skills.map((skill) => ({ id: id(), name: skill.name, category: skill.category }));
  const skillId = (skillName: string) => skills.find((skill) => skill.name === skillName)?.id ?? "";
  return {
    setupComplete: true,
    contact: fixture.contact,
    experience: fixture.experience.map(({ accomplishments, ...entry }) => ({
      id: id(),
      ...entry,
      accomplishments: accomplishments.map((text) => ({ id: id(), text })),
    })),
    projects: fixture.projects.map(({ accomplishments, skills: names, ...entry }) => ({
      id: id(),
      ...entry,
      accomplishments: accomplishments.map((text) => ({ id: id(), text })),
      skillIds: names.map(skillId),
    })),
    education: fixture.education.map(({ courses, ...entry }) => ({
      id: id(),
      ...entry,
      // The same order as db/queries/transcript.ts listCourses: term, then code, then title.
      courses: [...courses]
        .sort((a, b) => compareTerms(a.term, b.term) || (a.code ?? "").localeCompare(b.code ?? "") || a.title.localeCompare(b.title))
        .map((course) => ({ id: id(), title: course.title, term: course.term })),
    })),
    skills,
  };
}
