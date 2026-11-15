import { describe, expect, it } from "vitest";
import { dedupe, dedupeKey } from "@/lib/jobs/dedupe";

// FR-008, research.md §R4: one posting per company, title and location; the
// first source in the order greenhouse, lever, arbeitnow, remoteok wins.

const posting = (source: "greenhouse" | "lever" | "remoteok" | "arbeitnow", company: string, title: string, location: string | null) => ({
  source,
  dedupeKey: dedupeKey({ company, title, location }),
  id: `${source}-${title}`,
});

describe("dedupeKey", () => {
  it("ignores case, punctuation and extra spaces", () => {
    expect(dedupeKey({ company: "Example Robotics, Inc.", title: "Software  Engineering Intern", location: "Remote - US" })).toBe(
      dedupeKey({ company: "example robotics inc", title: "software engineering intern!", location: "remote   us" }),
    );
  });

  it("keeps different locations apart", () => {
    expect(dedupeKey({ company: "A", title: "B", location: "Example City" })).not.toBe(dedupeKey({ company: "A", title: "B", location: "Example Town" }));
  });

  it("treats a missing location as empty", () => {
    expect(dedupeKey({ company: "A", title: "B", location: null })).toBe("a|b|");
  });
});

describe("dedupe", () => {
  it("keeps the company board's copy over the remote board's", () => {
    const list = [
      posting("remoteok", "Example Robotics", "Software Engineering Intern", "Remote - US"),
      posting("arbeitnow", "Example Robotics", "Software Engineering Intern", "Remote - US"),
      posting("greenhouse", "Example Robotics", "Software Engineering Intern", "Remote - US"),
      posting("lever", "Other Co", "Analyst", null),
    ];
    const out = dedupe(list);
    expect(out.map((p) => p.source)).toEqual(["greenhouse", "lever"]);
  });

  it("orders lever before arbeitnow before remoteok", () => {
    const out = dedupe([posting("remoteok", "A", "B", null), posting("arbeitnow", "A", "B", null), posting("lever", "A", "B", null)]);
    expect(out.map((p) => p.source)).toEqual(["lever"]);
    expect(dedupe([posting("remoteok", "A", "B", null), posting("arbeitnow", "A", "B", null)]).map((p) => p.source)).toEqual(["arbeitnow"]);
  });

  it("keeps the original order of the postings that survive", () => {
    const list = [posting("remoteok", "A", "1", null), posting("lever", "B", "2", null), posting("arbeitnow", "C", "3", null)];
    expect(dedupe(list).map((p) => p.id)).toEqual(list.map((p) => p.id));
  });
});
