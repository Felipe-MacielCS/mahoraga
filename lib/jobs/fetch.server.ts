import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import robotsParser from "robots-parser";
import { JOB_TIMING, MAX_RESPONSE_BYTES, type SourceFailureCode, USER_AGENT } from "./constants";
import type { FetchResult, PoliteFetch } from "./types";

// The one place every job-source request goes through (research.md §R2,
// Constitution VI): an honest User-Agent on every request, robots.txt per
// RFC 9309 (cached 24 h), requests to one host one at a time at least
// max(Crawl-delay, 1 s) apart, a 10 s timeout and a 5 MB cap.
// tests/unit/jobs-fetch.test.ts proves each rule.

export type RobotsRecord = { status: "ok" | "unavailable" | "unreachable"; body: string | null; fetchedAt: Date };

/** Where robots.txt files are cached between runs; the database one is in db/queries/job-postings.ts. */
export type RobotsStore = {
  load(host: string): Promise<RobotsRecord | null>;
  save(host: string, record: RobotsRecord): Promise<void>;
};

export function memoryRobotsStore(): RobotsStore {
  const records = new Map<string, RobotsRecord>();
  return {
    load: async (host) => records.get(host) ?? null,
    save: async (host, record) => {
      records.set(host, record);
    },
  };
}

type Options = {
  robotsStore: RobotsStore;
  fetchImpl?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  mode?: "live" | "fake";
  timeoutMs?: number;
  maxBytes?: number;
  /** Fake mode only: where fixtures live (default tests/fixtures/jobs). */
  fixturesDir?: string;
};

type Rules = { allowed(url: string): boolean; delayMs: number };

const MAX_REDIRECTS = 5;
const ROBOTS_MAX_BYTES = 500 * 1024;
const ALLOW_ALL: Rules = { allowed: () => true, delayMs: JOB_TIMING.minDelayMs };
const DENY_ALL: Rules = { allowed: () => false, delayMs: JOB_TIMING.minDelayMs };

class Failure extends Error {
  constructor(readonly code: SourceFailureCode) {
    super(code);
  }
}

/** Reads a body, stopping as soon as it passes `max` bytes. */
async function readCapped(response: Response, max: number): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) throw new Failure("TOO_LARGE");
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      throw new Failure("TOO_LARGE");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export function createPoliteFetch(options: Options): PoliteFetch {
  const mode = options.mode ?? "live";
  const fetchImpl = mode === "fake" ? fakeFetch(options.fixturesDir) : (options.fetchImpl ?? fetch);
  const now = options.now ?? Date.now;
  // In fake mode nothing reaches a real host, so the waits are skipped (the order still holds).
  const sleep = mode === "fake" ? async () => undefined : (options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))));
  const timeoutMs = options.timeoutMs ?? JOB_TIMING.requestTimeoutMs;
  const maxBytes = options.maxBytes ?? MAX_RESPONSE_BYTES;

  const queues = new Map<string, Promise<void>>();
  const lastDone = new Map<string, number>();
  const rulesByHost = new Map<string, Promise<Rules>>();

  /** Runs `task` after every earlier request to `host` and at least `delayMs` after the last one ended. */
  async function onHost<T>(host: string, delayMs: number, task: () => Promise<T>): Promise<T> {
    const previous = queues.get(host) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((resolve) => (release = resolve));
    queues.set(host, previous.then(() => mine));
    await previous;
    try {
      const wait = (lastDone.get(host) ?? -Infinity) + delayMs - now();
      if (wait > 0) await sleep(wait);
      return await task();
    } finally {
      lastDone.set(host, now());
      release();
    }
  }

  /** One HTTP GET with the User-Agent and the timeout; redirects are returned, not followed. */
  async function request(url: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetchImpl(url, {
        headers: { "user-agent": USER_AGENT, accept: "application/json, text/plain;q=0.9, */*;q=0.1" },
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
      });
    } catch {
      throw new Failure(controller.signal.aborted ? "TIMEOUT" : "UNREACHABLE");
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchRobots(host: string): Promise<RobotsRecord> {
    let url = `https://${host}/robots.txt`;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const target = new URL(url);
      let response: Response;
      try {
        response = await onHost(target.host, JOB_TIMING.minDelayMs, () => request(url));
      } catch {
        return { status: "unreachable", body: null, fetchedAt: new Date(now()) };
      }
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) break;
        url = new URL(location, url).href;
        continue;
      }
      if (response.status >= 200 && response.status < 300) {
        try {
          return { status: "ok", body: await readCapped(response, ROBOTS_MAX_BYTES), fetchedAt: new Date(now()) };
        } catch {
          // RFC 9309 §2.5: parse at least the first 500 KiB; an oversized file is treated as unreachable here.
          return { status: "unreachable", body: null, fetchedAt: new Date(now()) };
        }
      }
      if (response.status >= 400 && response.status < 500) return { status: "unavailable", body: null, fetchedAt: new Date(now()) };
      return { status: "unreachable", body: null, fetchedAt: new Date(now()) };
    }
    // Too many redirects: RFC 9309 §2.3.1.2 treats it as unavailable after 5 hops; we stay on the safe side.
    return { status: "unreachable", body: null, fetchedAt: new Date(now()) };
  }

  function toRules(host: string, record: RobotsRecord): Rules {
    if (record.status === "unavailable") return ALLOW_ALL;
    if (record.status === "unreachable" || record.body === null) return DENY_ALL;
    const robots = robotsParser(`https://${host}/robots.txt`, record.body);
    const crawlDelay = robots.getCrawlDelay(USER_AGENT);
    return {
      allowed: (url) => robots.isAllowed(url, USER_AGENT) !== false,
      delayMs: Math.max(JOB_TIMING.minDelayMs, typeof crawlDelay === "number" && crawlDelay > 0 ? crawlDelay * 1000 : 0),
    };
  }

  async function loadRules(host: string): Promise<Rules> {
    const cached = await options.robotsStore.load(host).catch(() => null);
    if (cached && cached.status !== "unreachable" && now() - cached.fetchedAt.getTime() < JOB_TIMING.robotsTtlMs) {
      return toRules(host, cached);
    }
    const record = await fetchRobots(host);
    // An unreachable robots.txt disallows the host for this run only (RFC 9309 §2.3.1.4); it isn't cached.
    if (record.status !== "unreachable") await options.robotsStore.save(host, record).catch(() => undefined);
    return toRules(host, record);
  }

  function rulesFor(host: string): Promise<Rules> {
    let rules = rulesByHost.get(host);
    if (!rules) {
      rules = loadRules(host);
      rulesByHost.set(host, rules);
    }
    return rules;
  }

  async function get(url: string, hops = 0): Promise<FetchResult> {
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      return { ok: false, code: "BAD_RESPONSE" };
    }
    if (target.protocol !== "https:") return { ok: false, code: "BAD_RESPONSE" };

    const rules = await rulesFor(target.host);
    if (!rules.allowed(target.href)) return { ok: false, code: "ROBOTS_DISALLOWED" };

    let outcome: FetchResult | { redirect: string };
    try {
      outcome = await onHost(target.host, rules.delayMs, async (): Promise<FetchResult | { redirect: string }> => {
        const response = await request(target.href);
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get("location");
          if (!location || hops >= MAX_REDIRECTS) return { ok: false, code: "BAD_RESPONSE" };
          return { redirect: new URL(location, target).href };
        }
        if (response.status === 429) return { ok: false, code: "RATE_LIMITED" };
        if (response.status >= 500) return { ok: false, code: "UNREACHABLE" };
        if (response.status < 200 || response.status >= 300) return { ok: false, code: "BAD_RESPONSE" };
        return { ok: true, body: await readCapped(response, maxBytes) };
      });
    } catch (error) {
      return { ok: false, code: error instanceof Failure ? error.code : "UNREACHABLE" };
    }
    // A redirect is followed after this host's turn ends, through the same robots and delay rules.
    return "redirect" in outcome ? get(outcome.redirect, hops + 1) : outcome;
  }

  return { get: (url) => get(url) };
}

// ---------------------------------------------------------------------------
// Fake mode (research.md §R9): fixture files instead of the network, so tests
// and the production build Playwright runs never touch a job board.
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** Fills in fixture date tokens: "{{iso:-3}}" → ISO string, "{{ms:-3}}" / "{{s:-3}}" → epoch numbers. */
export function renderFixture(text: string, now: Date): string {
  return text.replace(/"\{\{(iso|ms|s):(-?\d+(?:\.\d+)?)\}\}"/g, (_, unit: string, days: string) => {
    const at = now.getTime() + Number(days) * DAY_MS;
    if (unit === "iso") return JSON.stringify(new Date(at).toISOString());
    return String(unit === "ms" ? at : Math.floor(at / 1000));
  });
}

type FakeConfig = {
  hosts: Record<string, string>;
  boards: Record<string, { token: string; name: string }[]>;
  feeds: Record<string, string>;
};

const HOST_SOURCE: Record<string, string> = {
  "boards-api.greenhouse.io": "greenhouse",
  "api.lever.co": "lever",
  "remoteok.com": "remoteok",
  "www.arbeitnow.com": "arbeitnow",
};

export function fixturesRoot(dir?: string): string {
  return dir ?? path.join(process.cwd(), "tests", "fixtures", "jobs");
}

/** fake-sources.json, with fake-sources.local.json (written by a test for one scenario) on top. */
export function readFakeConfig(dir?: string): FakeConfig {
  const root = fixturesRoot(dir);
  const base = JSON.parse(readFileSync(path.join(root, "fake-sources.json"), "utf8")) as FakeConfig;
  const localPath = path.join(root, "fake-sources.local.json");
  if (!existsSync(localPath)) return base;
  const local = JSON.parse(readFileSync(localPath, "utf8")) as Partial<FakeConfig>;
  return { hosts: { ...base.hosts, ...local.hosts }, boards: { ...base.boards, ...local.boards }, feeds: { ...base.feeds, ...local.feeds } };
}

function fakeFetch(dir?: string): typeof fetch {
  if (process.env.VERCEL_ENV === "production") {
    throw new Error("Fake job sources must not run in production. Set JOB_SOURCES=live.");
  }
  const root = fixturesRoot(dir);
  const file = (name: string) => readFileSync(path.join(root, name), "utf8");
  const notFound = () => new Response("not found", { status: 404 });

  return (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const config = readFakeConfig(dir);
    if (url.pathname === "/robots.txt") {
      const robots = config.hosts[url.host];
      return robots ? new Response(file(robots)) : notFound();
    }
    const source = HOST_SOURCE[url.host];
    const feed = source ? config.feeds[source] : undefined;
    if (!source || !feed) return notFound();
    const now = new Date();

    if (source === "greenhouse" || source === "lever") {
      // /v1/boards/{token}/jobs and /v0/postings/{site}
      const token = url.pathname.split("/")[3];
      if (!config.boards[source]?.some((board) => board.token === token)) return notFound();
    }
    if (source === "arbeitnow") {
      const page = Number(url.searchParams.get("page") ?? "1");
      if (page > 1) {
        const pageFile = feed.replace(/\.json$/, `-${page}.json`);
        if (!existsSync(path.join(root, pageFile))) return new Response(JSON.stringify({ data: [], links: { next: null } }));
        return new Response(renderFixture(file(pageFile), now));
      }
    }
    return new Response(renderFixture(file(feed), now));
  }) as typeof fetch;
}
