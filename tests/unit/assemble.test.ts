import { describe, expect, it } from "vitest";
import { buildAiInput } from "@/lib/resume/ai-input";
import { assembleResume, formatDates } from "@/lib/resume/assemble";
import { type ModelOutput, outputSchema } from "@/lib/resume/output-schema";
import type { ResumeProfile } from "@/lib/resume/profile";
import { verifyEntries, verifySummary } from "@/lib/resume/verify";
import { profileFromFixture, readAnswer } from "../helpers/resume-profile";

// FR-010 to FR-013, FR-019, FR-020, FR-022, FR-023: what the app prints, and
// in what order, is decided here from the profile, never by the model.

const NOW = new Date("2026-11-08T12:00:00Z");

function assemble(profile: ResumeProfile, output: ModelOutput) {
  const { index } = buildAiInput(profile, "x".repeat(200), NOW);
  const entries = verifyEntries(output.entries, index).entries;
  const summary = verifySummary(output.summary, index).kept;
  return assembleResume({ output, entries, summary, index, profile, now: NOW });
}

const clean = () => outputSchema.parse(readAnswer("clean"));

describe("assembleResume", () => {
  it("puts Education first for a current student (FR-020)", () => {
    const { content } = assemble(profileFromFixture("student"), clean());
    expect(content.sectionOrder).toEqual(["summary", "education", "experience", "projects", "skills"]);
  });

  it("puts Experience first when no education is recent (FR-020)", () => {
    const profile = profileFromFixture("experienced");
    const output = clean();
    output.entries = [
      { ref: "x1", rank: 1, bullets: [{ text: "Maintained 120 Windows and Linux servers across two data centers", sources: ["a1"] }] },
    ];
    output.summary = [];
    output.skills = [];
    output.courses = [];
    const { content } = assemble(profile, output);
    expect(content.sectionOrder).toEqual(["experience", "education"]);
    profile.education[0].endMonth = "2026-01-01";
    expect(assemble(profile, output).content.sectionOrder).toEqual(["education", "experience"]);
  });

  it("orders sections by the rule for an education entry that ended within 12 months", () => {
    const profile = profileFromFixture("student");
    profile.education[0].endMonth = "2026-05-01";
    expect(assemble(profile, clean()).content.sectionOrder[1]).toBe("education");
    profile.education[0].endMonth = "2025-05-01";
    expect(assemble(profile, clean()).content.sectionOrder.slice(0, 3)).toEqual(["summary", "experience", "projects"]);
  });

  it("orders entries reverse-chronologically and keeps the model's bullet order (FR-023)", () => {
    const { content } = assemble(profileFromFixture("student"), clean());
    expect(content.experience.map((e) => e.heading)).toEqual(["IT Support Assistant", "Software Engineering Intern"]);
    expect(content.projects.map((p) => p.heading)).toEqual(["Campus Events Finder", "Budget Tracker"]);
    expect(content.experience[1].bullets[0].text).toMatch(/^Built an internal React/);
  });

  it("prints headings, dates, skills and courses from the profile, not the model (FR-010)", () => {
    const profile = profileFromFixture("student");
    const { content } = assemble(profile, clean());
    expect(content.experience[0]).toMatchObject({
      id: profile.experience[0].id,
      heading: "IT Support Assistant",
      subheading: "Example State University Help Desk",
      dates: "Sep 2025 – Present",
    });
    expect(content.experience[1].dates).toBe("Jun 2025 – Aug 2025");
    expect(content.education[0]).toMatchObject({
      school: "Example State University",
      credential: "Bachelor of Science",
      fieldOfStudy: "Computer Science",
      dates: "Aug 2023 – Expected May 2027",
    });
    expect(content.education[0].courses.map((c) => c.title)).toEqual([
      "Data Structures",
      "Operating Systems",
      "Computer Networks",
      "Database Systems",
    ]);
  });

  it("maps bullet sources to accomplishment ids", () => {
    const profile = profileFromFixture("student");
    const { content } = assemble(profile, clean());
    expect(content.experience[1].bullets[0].sources).toEqual([profile.experience[1].accomplishments[0].id]);
    expect(content.summary?.[0].sources).toEqual([profile.experience[1].accomplishments[0].id, profile.projects[0].accomplishments[0].id]);
  });

  it("groups skills by category in the model's order and ignores unknown refs (FR-011)", () => {
    const output = clean();
    output.skills = ["s99", "s5", "s1", "c1", "s2"];
    const { content } = assemble(profileFromFixture("student"), output);
    expect(content.skills).toEqual([
      { category: "Frameworks & Tools", items: [expect.objectContaining({ name: "React" })] },
      { category: "Languages", items: [expect.objectContaining({ name: "TypeScript" }), expect.objectContaining({ name: "Python" })] },
    ]);
  });

  it("leaves coursework out with fewer than 4 valid courses (FR-012)", () => {
    const output = clean();
    output.courses = ["c1", "c2", "c99"];
    const { content } = assemble(profileFromFixture("student"), output);
    expect(content.education[0].courses).toEqual([]);
  });

  it("shows GPA only when asked for or at least 75% of the scale (FR-013)", () => {
    const profile = profileFromFixture("student");
    expect(assemble(profile, clean()).content.education[0].gpa).toBe("3.6/4.0");
    profile.education[0].gpa = 2.9;
    expect(assemble(profile, clean()).content.education[0].gpa).toBeUndefined();
    const asks = clean();
    asks.analysis.asksForGpa = true;
    expect(assemble(profile, asks).content.education[0].gpa).toBe("2.9/4.0");
  });

  it("leaves empty sections out (FR-019)", () => {
    const output = clean();
    output.summary = [];
    output.skills = [];
    const { content } = assemble(profileFromFixture("student"), output);
    expect(content.sectionOrder).toEqual(["education", "experience", "projects"]);
  });

  it("records entry ranks and the accomplishments that are evidence for required items", () => {
    const profile = profileFromFixture("student");
    const { meta } = assemble(profile, clean());
    expect(meta.ranks[profile.experience[1].id]).toBe(1);
    expect(meta.ranks[profile.projects[1].id]).toBe(4);
    expect(meta.protectedSources).toContain(profile.experience[1].accomplishments[0].id);
  });
});

describe("formatDates (FR-022)", () => {
  it.each([
    [{ start: "2025-01-01", end: "2026-05-01" }, "Jan 2025 – May 2026"],
    [{ start: "2025-09-01", end: null, current: true }, "Sep 2025 – Present"],
    [{ start: "2023-08-01", end: "2027-05-01", expected: true }, "Aug 2023 – Expected May 2027"],
    [{ start: null, end: "2027-05-01", expected: true }, "Expected May 2027"],
    [{ start: "2025-01-01", end: null }, "Jan 2025"],
    [{ start: null, end: null }, undefined],
  ])("formats %j as %s", (input, expected) => {
    expect(formatDates({ current: false, expected: false, ...input }, NOW)).toBe(expected);
  });
});
