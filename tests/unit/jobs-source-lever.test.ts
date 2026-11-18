import { describe, expect, it } from "vitest";
import { lever } from "@/lib/jobs/sources/lever";
import { fixture, NOW, stubFetch } from "../helpers/jobs";

// FR-004a, FR-006, contracts/job-sources.md: the Lever adapter against saved responses.

const board = { token: "examplehealth", company: "Example Health Labs" };

describe("lever adapter", () => {
  it("requests exactly the site's postings as JSON", async () => {
    const { http, urls } = stubFetch(fixture("lever", "ok.json"));
    await lever.fetchBoard(board, http, NOW);
    expect(urls).toEqual(["https://api.lever.co/v0/postings/examplehealth?mode=json"]);
  });

  it("maps postings per the contract and drops the old one", async () => {
    const result = await lever.fetchBoard(board, stubFetch(fixture("lever", "ok.json")).http, NOW);
    if (!result.ok) throw new Error(result.code);
    expect(result.dropped).toBe(1);
    const [intern, analyst, contract] = result.postings;
    expect(intern).toMatchObject({
      source: "lever",
      board: "examplehealth",
      externalId: "aaaaaaaa-0000-4000-8000-000000000001",
      title: "Software Engineering Intern",
      company: "Example Health Labs",
      location: "Example City, EX",
      remote: false,
      roleKind: "internship",
      url: "https://jobs.lever.co/examplehealth/aaaaaaaa-0000-4000-8000-000000000001",
    });
    expect(intern.postedAt.toISOString()).toBe("2026-11-12T12:00:00.000Z");
    expect(intern.description).toBe(
      "Example Health Labs builds scheduling software for clinics.\nYou will work with TypeScript and SQL.\n\nWhat you'll do\n- Build features in React\n- Write tests\n\nNice to have\n- PostgreSQL\n\nThis is a 12-week paid internship.",
    );
    expect(analyst).toMatchObject({ remote: true, roleKind: "full_time" });
    expect(contract.roleKind).toBe("contract");
    expect(contract.description).not.toMatch(/alert|<script/);
  });

  it("drops and counts every broken posting, including one dated in the future", async () => {
    expect(await lever.fetchBoard(board, stubFetch(fixture("lever", "broken.json")).http, NOW)).toEqual({ ok: true, postings: [], dropped: 5 });
  });

  it("reports a response that isn't JSON as BAD_RESPONSE", async () => {
    expect(await lever.fetchBoard(board, stubFetch(fixture("lever", "not-json.txt")).http, NOW)).toEqual({ ok: false, code: "BAD_RESPONSE" });
  });
});
