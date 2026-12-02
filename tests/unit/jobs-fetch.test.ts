import { globSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoliteFetch, memoryRobotsStore, renderFixture } from "@/lib/jobs/fetch.server";
import { USER_AGENT } from "@/lib/jobs/constants";

// FR-004, SC-006, research.md §R2 (Constitution VI): every request goes
// through PoliteFetch, which obeys robots.txt (RFC 9309), waits between
// requests to one host, identifies Mahoraga, and caps time and size.

type Route = (init?: RequestInit) => Response | Promise<Response>;

function fakeNet(routes: Record<string, Route>) {
  const calls: { url: string; at: number; ua: string | null }[] = [];
  const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, at: Date.now(), ua: new Headers(init?.headers).get("user-agent") });
    const route = routes[url];
    return route ? route(init) : new Response("not found", { status: 404 });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls, spy: fetchImpl };
}

const text = (body: string, status = 200) => () => new Response(body, { status });
const ALLOW = "User-agent: *\nAllow: /\n";

async function run<T>(promise: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return promise;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-14T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("identification", () => {
  it("sends the exact User-Agent on robots and feed requests", async () => {
    const net = fakeNet({ "https://a.example.test/robots.txt": text(ALLOW), "https://a.example.test/feed": text("[]") });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: true, body: "[]" });
    expect(net.calls.map((c) => c.ua)).toEqual([USER_AGENT, USER_AGENT]);
    expect(USER_AGENT).toBe("Mahoraga/1.0 (+https://github.com/Felipe-MacielCS/mahoraga; student job-matching project)");
  });
});

describe("robots.txt", () => {
  it("fetches robots once per host and reuses it for 24 hours through the store", async () => {
    const store = memoryRobotsStore();
    const net = fakeNet({
      "https://a.example.test/robots.txt": text(ALLOW),
      "https://a.example.test/one": text("1"),
      "https://a.example.test/two": text("2"),
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: store });
    await run(http.get("https://a.example.test/one"));
    await run(http.get("https://a.example.test/two"));
    // A new run (new PoliteFetch) within 24 hours reads robots from the store.
    vi.advanceTimersByTime(23 * 3600_000);
    await run(createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: store }).get("https://a.example.test/one"));
    expect(net.calls.filter((c) => c.url.endsWith("/robots.txt"))).toHaveLength(1);
    // After 24 hours it is fetched again.
    vi.advanceTimersByTime(2 * 3600_000);
    await run(createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: store }).get("https://a.example.test/one"));
    expect(net.calls.filter((c) => c.url.endsWith("/robots.txt"))).toHaveLength(2);
  });

  it("never requests a disallowed path", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": text("User-agent: *\nDisallow: /private/\n"),
      "https://a.example.test/private/feed": text("secret"),
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/private/feed"))).toEqual({ ok: false, code: "ROBOTS_DISALLOWED" });
    expect(net.calls.map((c) => c.url)).toEqual(["https://a.example.test/robots.txt"]);
  });

  it("follows rules for a Mahoraga group over the * group", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": text("User-agent: *\nAllow: /\n\nUser-agent: Mahoraga\nDisallow: /\n"),
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: false, code: "ROBOTS_DISALLOWED" });
  });

  it("treats a 404 robots.txt as no rules", async () => {
    const net = fakeNet({ "https://a.example.test/feed": text("ok") });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: true, body: "ok" });
  });

  it("requests nothing more on a host whose robots.txt answers 503", async () => {
    const net = fakeNet({ "https://a.example.test/robots.txt": text("down", 503), "https://a.example.test/feed": text("ok") });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: false, code: "ROBOTS_DISALLOWED" });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: false, code: "ROBOTS_DISALLOWED" });
    expect(net.calls.map((c) => c.url)).toEqual(["https://a.example.test/robots.txt"]);
  });

  it("requests nothing on a host whose robots.txt fails with a network error", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": () => {
        throw new TypeError("fetch failed");
      },
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: false, code: "ROBOTS_DISALLOWED" });
    expect(net.calls).toHaveLength(1);
  });

  it("follows up to 5 robots redirects, and gives up after that", async () => {
    const hop = (to: string) => () => new Response(null, { status: 301, headers: { location: to } });
    const routes: Record<string, Route> = { "https://a.example.test/robots.txt": hop("https://a.example.test/r1") };
    for (let i = 1; i <= 4; i++) routes[`https://a.example.test/r${i}`] = hop(`https://a.example.test/r${i + 1}`);
    routes["https://a.example.test/r5"] = text("User-agent: *\nDisallow: /\n");
    const net = fakeNet(routes);
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: false, code: "ROBOTS_DISALLOWED" });
    expect(net.calls.at(-1)?.url).toBe("https://a.example.test/r5");

    routes["https://a.example.test/r5"] = hop("https://a.example.test/r6");
    routes["https://a.example.test/r6"] = text("User-agent: *\nDisallow: /\n");
    routes["https://a.example.test/feed"] = text("ok");
    const net2 = fakeNet(routes);
    const http2 = createPoliteFetch({ fetchImpl: net2.fetchImpl, robotsStore: memoryRobotsStore() });
    // Too many redirects: robots is unreachable, so nothing is requested.
    expect(await run(http2.get("https://a.example.test/feed"))).toEqual({ ok: false, code: "ROBOTS_DISALLOWED" });
    expect(net2.calls.some((c) => c.url.endsWith("/r6"))).toBe(false);
  });
});

describe("rate limit", () => {
  it("spaces requests to one host at least 1 second apart", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": text(ALLOW),
      "https://a.example.test/1": text("1"),
      "https://a.example.test/2": text("2"),
      "https://a.example.test/3": text("3"),
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    await run(Promise.all(["1", "2", "3"].map((p) => http.get(`https://a.example.test/${p}`))));
    const times = net.calls.map((c) => c.at);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(1000);
  });

  it("uses Crawl-delay when it is longer than 1 second", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": text("User-agent: *\nCrawl-delay: 3\n"),
      "https://a.example.test/1": text("1"),
      "https://a.example.test/2": text("2"),
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    await run(Promise.all([http.get("https://a.example.test/1"), http.get("https://a.example.test/2")]));
    const [, first, second] = net.calls.map((c) => c.at);
    expect(second - first).toBeGreaterThanOrEqual(3000);
  });

  it("doesn't make different hosts wait on each other", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": text(ALLOW),
      "https://b.example.test/robots.txt": text(ALLOW),
      "https://a.example.test/feed": text("a"),
      "https://b.example.test/feed": text("b"),
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    await run(Promise.all([http.get("https://a.example.test/feed"), http.get("https://b.example.test/feed")]));
    const feedTimes = net.calls.filter((c) => c.url.endsWith("/feed")).map((c) => c.at);
    expect(Math.abs(feedTimes[0] - feedTimes[1])).toBeLessThan(1000);
  });
});

describe("failures", () => {
  it("gives up after 10 seconds with TIMEOUT", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": text(ALLOW),
      "https://a.example.test/slow": (init) =>
        new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))),
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    const started = Date.now();
    expect(await run(http.get("https://a.example.test/slow"))).toEqual({ ok: false, code: "TIMEOUT" });
    expect(Date.now() - started).toBeLessThan(13_000);
  });

  it("drops a body over 5 MB with TOO_LARGE", async () => {
    const big = "x".repeat(5 * 1024 * 1024 + 1);
    const net = fakeNet({ "https://a.example.test/robots.txt": text(ALLOW), "https://a.example.test/big": text(big) });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/big"))).toEqual({ ok: false, code: "TOO_LARGE" });
  });

  it.each([
    [429, "RATE_LIMITED"],
    [500, "UNREACHABLE"],
    [503, "UNREACHABLE"],
    [404, "BAD_RESPONSE"],
  ])("maps a %s response to %s", async (status, code) => {
    const net = fakeNet({ "https://a.example.test/robots.txt": text(ALLOW), "https://a.example.test/feed": text("x", status) });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: false, code });
  });

  it("maps a network error to UNREACHABLE", async () => {
    const net = fakeNet({
      "https://a.example.test/robots.txt": text(ALLOW),
      "https://a.example.test/feed": () => {
        throw new TypeError("fetch failed");
      },
    });
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("https://a.example.test/feed"))).toEqual({ ok: false, code: "UNREACHABLE" });
  });

  it("refuses anything but https", async () => {
    const net = fakeNet({});
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore() });
    expect(await run(http.get("http://a.example.test/feed"))).toEqual({ ok: false, code: "BAD_RESPONSE" });
    expect(net.calls).toHaveLength(0);
  });
});

describe("fake mode (JOB_SOURCES=fake)", () => {
  it("serves the fixture files and never calls fetch", async () => {
    const net = fakeNet({});
    const http = createPoliteFetch({ fetchImpl: net.fetchImpl, robotsStore: memoryRobotsStore(), mode: "fake" });
    const feed = await run(http.get("https://remoteok.com/api"));
    expect(feed.ok).toBe(true);
    expect(feed.ok && JSON.parse(feed.body)[1].company).toBe("Example Web Studio");
    const board = await run(http.get("https://boards-api.greenhouse.io/v1/boards/examplerobotics/jobs?content=true"));
    expect(board.ok && JSON.parse(board.body).jobs.length).toBeGreaterThan(0);
    const unknown = await run(http.get("https://boards-api.greenhouse.io/v1/boards/not-a-board/jobs?content=true"));
    expect(unknown).toEqual({ ok: false, code: "BAD_RESPONSE" });
    expect(net.spy).not.toHaveBeenCalled();
  });

  it("fills in date tokens relative to now", () => {
    const now = new Date("2026-11-14T12:00:00Z");
    const out = JSON.parse(renderFixture('{"a":"{{iso:-2}}","b":"{{ms:-1}}","c":"{{s:0}}"}', now));
    expect(out.a).toBe("2026-11-12T12:00:00.000Z");
    expect(out.b).toBe(now.getTime() - 86_400_000);
    expect(out.c).toBe(now.getTime() / 1000);
  });
});

describe("adapters never fetch directly", () => {
  it("has no fetch( call in lib/jobs/sources", () => {
    const files = globSync("lib/jobs/sources/**/*.ts");
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(readFileSync(file, "utf8"), file).not.toMatch(/\bfetch\s*\(/);
  });
});
