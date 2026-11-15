import { describe, expect, it } from "vitest";
import { greenhouse } from "@/lib/jobs/sources/greenhouse";
import { fixture, NOW, stubFetch } from "../helpers/jobs";

// FR-004a, FR-006, contracts/job-sources.md: the Greenhouse adapter against saved responses.

const board = { token: "examplerobotics", company: "Example Robotics" };

describe("greenhouse adapter", () => {
  it("requests exactly the board's job list with content", async () => {
    const { http, urls } = stubFetch(fixture("greenhouse", "ok.json"));
    await greenhouse.fetchBoard(board, http, NOW);
    expect(urls).toEqual(["https://boards-api.greenhouse.io/v1/boards/examplerobotics/jobs?content=true"]);
  });

  it("maps postings per the contract and drops the old one", async () => {
    const result = await greenhouse.fetchBoard(board, stubFetch(fixture("greenhouse", "ok.json")).http, NOW);
    if (!result.ok) throw new Error(result.code);
    expect(result.dropped).toBe(1);
    expect(result.postings).toHaveLength(3);
    const [intern, remote, scripted] = result.postings;
    expect(intern).toMatchObject({
      source: "greenhouse",
      board: "examplerobotics",
      externalId: "1001",
      title: "Software Engineering Intern",
      company: "Example Robotics",
      location: "Example City, EX",
      remote: false,
      roleKind: "internship",
      url: "https://job-boards.greenhouse.io/examplerobotics/jobs/1001",
    });
    // first_published, not updated_at (research.md §R1, T000).
    expect(intern.postedAt.toISOString()).toBe("2026-11-12T12:00:00.000Z");
    expect(intern.description).toContain("- Build features in TypeScript and React");
    expect(remote.remote).toBe(true);
    expect(scripted.description).not.toMatch(/alert|<script|color:red/);
    expect(scripted.description).toContain('Join our "Platform" team & build tools.');
    expect(scripted.description).toContain("Café on site.");
  });

  it("drops and counts every broken posting", async () => {
    const result = await greenhouse.fetchBoard(board, stubFetch(fixture("greenhouse", "broken.json")).http, NOW);
    expect(result).toEqual({ ok: true, postings: [], dropped: 5 });
  });

  it("reports a response that isn't the expected shape as BAD_RESPONSE", async () => {
    expect(await greenhouse.fetchBoard(board, stubFetch(fixture("greenhouse", "not-json.txt")).http, NOW)).toEqual({ ok: false, code: "BAD_RESPONSE" });
    expect(await greenhouse.fetchBoard(board, stubFetch('{"unexpected":true}').http, NOW)).toEqual({ ok: false, code: "BAD_RESPONSE" });
  });

  it("passes fetch failures through", async () => {
    expect(await greenhouse.fetchBoard(board, stubFetch({ ok: false, code: "ROBOTS_DISALLOWED" }).http, NOW)).toEqual({
      ok: false,
      code: "ROBOTS_DISALLOWED",
    });
  });
});
