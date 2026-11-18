import { describe, expect, it } from "vitest";
import { arbeitnow } from "@/lib/jobs/sources/arbeitnow";
import { fixture, NOW, stubFetch } from "../helpers/jobs";

// FR-004a, FR-006, contracts/job-sources.md: the Arbeitnow adapter against saved responses.

const board = { token: "", company: null };

describe("arbeitnow adapter", () => {
  it("requests page 1 by default and the page asked for", async () => {
    const { http, urls } = stubFetch(fixture("arbeitnow", "ok.json"));
    await arbeitnow.fetchBoard(board, http, NOW);
    await arbeitnow.fetchBoard(board, http, NOW, 2);
    expect(urls).toEqual(["https://www.arbeitnow.com/api/job-board-api?page=1", "https://www.arbeitnow.com/api/job-board-api?page=2"]);
  });

  it("maps postings per the contract, drops the old one, and says whether there are more pages", async () => {
    const result = await arbeitnow.fetchBoard(board, stubFetch(fixture("arbeitnow", "ok.json")).http, NOW);
    if (!result.ok) throw new Error(result.code);
    expect(result.dropped).toBe(1);
    expect(result.hasMore).toBe(true);
    const [werkstudent, data, scripted] = result.postings;
    expect(werkstudent).toMatchObject({
      source: "arbeitnow",
      board: null,
      externalId: "werkstudent-software-example-gmbh-3001",
      title: "Werkstudent Software Development",
      company: "Example GmbH",
      location: "Example City",
      remote: false,
      roleKind: "internship",
    });
    expect(werkstudent.postedAt.toISOString()).toBe("2026-11-12T12:00:00.000Z");
    expect(data).toMatchObject({ remote: true, roleKind: "full_time" });
    expect(scripted).toMatchObject({ roleKind: "contract" });
    expect(scripted.description).not.toMatch(/alert|<script/);
  });

  it("drops and counts every broken posting", async () => {
    expect(await arbeitnow.fetchBoard(board, stubFetch(fixture("arbeitnow", "broken.json")).http, NOW)).toEqual({
      ok: true,
      postings: [],
      dropped: 5,
      hasMore: false,
    });
  });

  it("reports a response that isn't the expected shape as BAD_RESPONSE", async () => {
    expect(await arbeitnow.fetchBoard(board, stubFetch(fixture("arbeitnow", "not-json.txt")).http, NOW)).toEqual({ ok: false, code: "BAD_RESPONSE" });
    expect(await arbeitnow.fetchBoard(board, stubFetch("[]").http, NOW)).toEqual({ ok: false, code: "BAD_RESPONSE" });
  });
});
