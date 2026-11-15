import { describe, expect, it } from "vitest";
import { buildReviewInput } from "@/lib/jobs/review-input";
import { arbeitnow } from "@/lib/jobs/sources/arbeitnow";
import { greenhouse } from "@/lib/jobs/sources/greenhouse";
import { lever } from "@/lib/jobs/sources/lever";
import { remoteok } from "@/lib/jobs/sources/remoteok";
import { profileFromFixture, readProfileFixture } from "../helpers/resume-profile";
import { NOW, stubFetch } from "../helpers/jobs";

// FR-005, Constitution V: job sources receive no user data at all (feeds are
// fetched whole and filtered locally), and the AI review receives no contact
// details, links, ids or accomplishment text.

const full = profileFromFixture("full");
const fixture = readProfileFixture("full");
const contact = fixture.contact!;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe("requests to job sources", () => {
  it("contain nothing from the profile", async () => {
    const { http, urls } = stubFetch("[]");
    await greenhouse.fetchBoard({ token: "examplerobotics", company: "Example Robotics" }, http, NOW);
    await lever.fetchBoard({ token: "examplehealth", company: "Example Health Labs" }, http, NOW);
    await remoteok.fetchBoard({ token: "", company: null }, http, NOW);
    await arbeitnow.fetchBoard({ token: "", company: null }, http, NOW, 2);
    const profileWords = [
      contact.fullName,
      contact.contactEmail,
      ...fixture.skills.map((s) => s.name),
      ...fixture.experience.map((e) => e.title),
    ].map((word) => word.toLowerCase());
    for (const url of urls) {
      for (const word of profileWords) expect(decodeURIComponent(url).toLowerCase()).not.toContain(word);
    }
    expect(urls).toEqual([
      "https://boards-api.greenhouse.io/v1/boards/examplerobotics/jobs?content=true",
      "https://api.lever.co/v0/postings/examplehealth?mode=json",
      "https://remoteok.com/api",
      "https://www.arbeitnow.com/api/job-board-api?page=2",
    ]);
  });
});

describe("the AI review input for the full profile", () => {
  const candidate = {
    id: "00000000-0000-4000-8000-00000000abcd",
    title: "Software Engineer",
    company: "Example Co",
    location: "Example City",
    remote: false,
    roleKind: null,
    description: "Build things.",
  };
  const { user } = buildReviewInput(full, { location: "Example City", includeRemote: true, remoteOnly: false, roleKinds: [] }, [candidate], NOW);

  it("has no contact markers", () => {
    expect(user).not.toContain("@");
    expect(user).not.toContain("+1");
    expect(user.toLowerCase()).not.toContain("linkedin");
    expect(user.toLowerCase()).not.toContain("github");
    expect(user).not.toMatch(/https?:\/\//);
    expect(user).not.toContain(contact.fullName);
    if (contact.preferredName) expect(user).not.toContain(contact.preferredName);
  });

  it("has no ids", () => {
    expect(user).not.toMatch(UUID);
  });

  it("has no accomplishment text", () => {
    for (const entry of [...fixture.experience, ...fixture.projects]) {
      for (const text of entry.accomplishments) expect(user).not.toContain(text);
    }
  });

  it("has no school names or grades", () => {
    for (const entry of fixture.education) expect(user).not.toContain(entry.school);
    expect(user).not.toMatch(/"gpa"|"honors"|"courses"/);
  });
});
