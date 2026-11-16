import "server-only";
import { COMPANIES } from "../companies";
import { JOB_SOURCES, type JobSourceId } from "../constants";
import { readFakeConfig } from "../fetch.server";
import type { Board, JobSource } from "../types";
import { arbeitnow } from "./arbeitnow";
import { greenhouse } from "./greenhouse";
import { lever } from "./lever";
import { remoteok } from "./remoteok";

// The four sources and their fetch units (contracts/job-sources.md). Company
// boards come from lib/jobs/companies.ts; with JOB_SOURCES=fake they come from
// tests/fixtures/jobs/fake-sources.json instead.

export const SOURCES: Record<JobSourceId, JobSource> = { greenhouse, lever, remoteok, arbeitnow };

export function boardsFor(source: JobSourceId, mode: "live" | "fake"): Board[] {
  if (source === "remoteok" || source === "arbeitnow") return [{ token: "", company: null }];
  if (mode === "fake") {
    return (readFakeConfig().boards[source] ?? []).map((board) => ({ token: board.token, company: board.name }));
  }
  return COMPANIES.filter((company) => company.ats === source).map((company) => ({ token: company.token, company: company.name }));
}

/** Every (source, board) pair the mode fetches; searches read only these from the cache. */
export function activeBoards(mode: "live" | "fake"): { source: JobSourceId; board: string }[] {
  return JOB_SOURCES.flatMap((source) => boardsFor(source, mode).map((board) => ({ source, board: board.token })));
}
