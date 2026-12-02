import { readFileSync } from "node:fs";
import path from "node:path";
import { renderFixture } from "@/lib/jobs/fetch.server";
import type { FetchResult, PoliteFetch } from "@/lib/jobs/types";

// Helpers for the job-matching unit tests (feature 004). Fixtures are fake
// saved responses (tests/fixtures/jobs); nothing touches the network.

export const NOW = new Date("2026-11-14T12:00:00Z");

export function fixture(source: string, name: string, now = NOW): string {
  return renderFixture(readFileSync(path.join("tests", "fixtures", "jobs", source, name), "utf8"), now);
}

/** A PoliteFetch that answers every URL with `body` (or a failure) and records the URLs asked for. */
export function stubFetch(answer: string | FetchResult) {
  const urls: string[] = [];
  const http: PoliteFetch = {
    async get(url) {
      urls.push(url);
      return typeof answer === "string" ? { ok: true, body: answer } : answer;
    },
  };
  return { http, urls };
}
