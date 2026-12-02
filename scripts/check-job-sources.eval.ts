import { describe, expect, it } from "vitest";
import { JOB_SOURCES } from "@/lib/jobs/constants";
import { jobsEnv } from "@/lib/env.server";
import { createPoliteFetch, memoryRobotsStore } from "@/lib/jobs/fetch.server";
import { boardsFor, SOURCES } from "@/lib/jobs/sources";

// Live check of every job source (research.md §R9, task T047). Run by hand
// with `npm run check:job-sources` before a demo and whenever an adapter
// changes; never in CI. It goes through the real PoliteFetch (robots.txt,
// User-Agent, at least 1 s per host), fetches each board once, prints posting
// and drop counts or the failure code, and writes nothing to the database.

describe("live job sources", () => {
  it(
    "fetches each source once and reports counts",
    async () => {
      expect(jobsEnv().JOB_SOURCES, "Set JOB_SOURCES=live (or leave it unset) to check the live sources").toBe("live");
      const http = createPoliteFetch({ mode: "live", robotsStore: memoryRobotsStore() });
      const now = new Date();
      const rows: { source: string; board: string; result: string; kept: number; dropped: number; seconds: number }[] = [];

      await Promise.all(
        JOB_SOURCES.map(async (id) => {
          for (const board of boardsFor(id, "live")) {
            const started = performance.now();
            const result = await SOURCES[id].fetchBoard(board, http, now);
            rows.push({
              source: id,
              board: board.token || "(feed)",
              result: result.ok ? "ok" : result.code,
              kept: result.ok ? result.postings.length : 0,
              dropped: result.ok ? result.dropped : 0,
              seconds: Math.round((performance.now() - started) / 100) / 10,
            });
          }
        }),
      );

      rows.sort((a, b) => a.source.localeCompare(b.source) || a.board.localeCompare(b.board));
      console.table(rows);
      const totals = JOB_SOURCES.map((id) => {
        const mine = rows.filter((row) => row.source === id);
        return { source: id, boards: mine.length, ok: mine.filter((row) => row.result === "ok").length, kept: mine.reduce((n, r) => n + r.kept, 0), dropped: mine.reduce((n, r) => n + r.dropped, 0) };
      });
      console.table(totals);
      for (const total of totals) expect(total.ok, `${total.source}: no board answered`).toBeGreaterThan(0);
    },
  );
});
