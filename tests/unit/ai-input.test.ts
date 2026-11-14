import { describe, expect, it } from "vitest";
import { buildAiInput } from "@/lib/resume/ai-input";
import { profileFromFixture, readJob } from "../helpers/resume-profile";

// research.md §R3, FR-034, SC-006: the AI gets resume content only, with
// short references instead of ids, and never contact details or links.

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function markedProfile() {
  const profile = profileFromFixture("student");
  profile.contact = {
    fullName: "MARKER-FULLNAME",
    preferredName: "MARKER-PREFERRED",
    contactEmail: "marker-email@example.test",
    phone: "MARKER-PHONE-555",
    linkedinUrl: "https://linkedin.com/in/marker-linkedin",
    githubUrl: "https://github.com/marker-github",
    websiteUrl: "https://marker-website.example.test",
  };
  profile.projects[0].url = "https://github.com/marker-project-url";
  return profile;
}

describe("buildAiInput", () => {
  const job = readJob("software-intern");
  const { user, index } = buildAiInput(markedProfile(), job, new Date("2026-11-08T12:00:00Z"));

  it("contains no contact detail, link or database id", () => {
    for (const marker of ["MARKER", "marker", "linkedin.com", "github.com/", "example.test"]) {
      expect(user.split("<job_description>")[0]).not.toContain(marker);
    }
    expect(user).not.toMatch(UUID);
  });

  it("gives every item a short reference in display order", () => {
    expect(user).toContain('"ref":"x1","title":"IT Support Assistant"');
    expect(user).toContain('"ref":"x2","title":"Software Engineering Intern"');
    expect(user).toContain('"ref":"p1","name":"Campus Events Finder"');
    expect(user).toContain('"ref":"a1","text":"Resolved hardware');
    expect(user).toContain('"ref":"a9","text":"Built a personal budgeting app');
    expect(user).toContain('"ref":"d1","school":"Example State University"');
    expect(user).toContain('"ref":"c1","title":"Data Structures"');
    expect(user).toContain('"ref":"s1","name":"TypeScript"');
  });

  it("maps references back to ids, kinds and parent entries", () => {
    const profile = markedProfile();
    expect(index.get("x1")).toMatchObject({ kind: "experience", id: profile.experience[0].id });
    expect(index.get("a4")).toMatchObject({ kind: "accomplishment", id: profile.experience[1].accomplishments[0].id, entryRef: "x2" });
    expect(index.get("a7")).toMatchObject({ kind: "accomplishment", entryRef: "p1" });
    expect(index.get("c6")).toMatchObject({ kind: "course", educationRef: "d1" });
    expect(index.get("s4")).toMatchObject({ kind: "skill", id: profile.skills[3].id });
    expect(index.get("a99")).toBeUndefined();
  });

  it("links project skills by reference", () => {
    expect(user).toContain('"skills":["s1","s7","s6"]');
  });

  it("states today's month", () => {
    expect(user).toContain('"today":"2026-11"');
  });

  it("wraps the job description unchanged", () => {
    expect(user).toContain(`<job_description>\n${job}\n</job_description>`);
  });
});
