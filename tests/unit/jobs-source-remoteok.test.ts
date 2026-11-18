import { describe, expect, it } from "vitest";
import { remoteok } from "@/lib/jobs/sources/remoteok";
import { fixture, NOW, stubFetch } from "../helpers/jobs";

// FR-004a, FR-006, contracts/job-sources.md: the Remote OK adapter against saved responses.

const board = { token: "", company: null };

describe("remoteok adapter", () => {
  it("requests exactly the public feed", async () => {
    const { http, urls } = stubFetch(fixture("remoteok", "ok.json"));
    await remoteok.fetchBoard(board, http, NOW);
    expect(urls).toEqual(["https://remoteok.com/api"]);
  });

  it("skips the legal notice, marks every job remote and drops the old one", async () => {
    const result = await remoteok.fetchBoard(board, stubFetch(fixture("remoteok", "ok.json")).http, NOW);
    if (!result.ok) throw new Error(result.code);
    expect(result.dropped).toBe(1);
    expect(result.postings).toHaveLength(3);
    expect(result.postings.every((p) => p.remote)).toBe(true);
    const [intern, backend, scripted] = result.postings;
    expect(intern).toMatchObject({
      source: "remoteok",
      board: null,
      externalId: "2001",
      title: "Software Engineering Intern",
      company: "Example Cloud",
      location: "Worldwide",
      roleKind: "internship",
      url: "https://remoteok.com/remote-jobs/remote-software-engineering-intern-example-cloud-2001",
    });
    expect(intern.postedAt.toISOString()).toBe("2026-11-13T12:00:00.000Z");
    expect(backend).toMatchObject({ location: null, roleKind: "full_time" });
    expect(scripted.description).not.toMatch(/alert|<script/);
  });

  it("drops and counts every broken posting", async () => {
    expect(await remoteok.fetchBoard(board, stubFetch(fixture("remoteok", "broken.json")).http, NOW)).toEqual({ ok: true, postings: [], dropped: 5 });
  });

  it("reports a response that isn't a JSON array as BAD_RESPONSE", async () => {
    expect(await remoteok.fetchBoard(board, stubFetch(fixture("remoteok", "not-json.txt")).http, NOW)).toEqual({ ok: false, code: "BAD_RESPONSE" });
    expect(await remoteok.fetchBoard(board, stubFetch('{"jobs":[]}').http, NOW)).toEqual({ ok: false, code: "BAD_RESPONSE" });
  });
});
