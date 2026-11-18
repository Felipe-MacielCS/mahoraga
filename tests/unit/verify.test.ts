import { describe, expect, it } from "vitest";
import { buildAiInput } from "@/lib/resume/ai-input";
import { cleanOutput, stripRefMarkers, verifyEntries, verifySummary } from "@/lib/resume/verify";
import { profileFromFixture } from "../helpers/resume-profile";

// research.md §R4, Principle I, FR-007 to FR-009, FR-014, FR-015: one case per reason code.

const { index } = buildAiInput(profileFromFixture("student"), "x".repeat(200), new Date("2026-11-08T12:00:00Z"));

const one = (entry: string, text: string, sources: string[]) =>
  verifyEntries([{ ref: entry, rank: 1, bullets: [{ text, sources }] }], index);

const reasonsOf = (entry: string, text: string, sources: string[]) => one(entry, text, sources).rejected[0]?.reasons ?? [];

describe("verifyEntries", () => {
  it("keeps a clean bullet", () => {
    const result = one("x2", "Fixed 15 bugs reported by the operations team", ["a6"]);
    expect(result.rejected).toEqual([]);
    expect(result.entries[0].bullets).toHaveLength(1);
  });

  it("rejects a bullet citing nothing (NO_SOURCE)", () => {
    expect(reasonsOf("x2", "Fixed bugs", [])).toContain("NO_SOURCE");
  });

  it("rejects an unknown reference (UNKNOWN_SOURCE)", () => {
    expect(reasonsOf("x2", "Shipped features", ["a99"])).toContain("UNKNOWN_SOURCE");
    expect(reasonsOf("x2", "Shipped features", ["s1"])).toContain("UNKNOWN_SOURCE");
  });

  it("rejects sources from two entries or from another entry (MIXED_ENTRIES)", () => {
    expect(reasonsOf("x2", "Built a dashboard and led a team", ["a4", "a7"])).toContain("MIXED_ENTRIES");
    expect(reasonsOf("x2", "Led a team of students", ["a7"])).toContain("MIXED_ENTRIES");
  });

  it("rejects a number that isn't in the sources (NUMBER_NOT_IN_SOURCE)", () => {
    expect(reasonsOf("x1", "Resolved tickets for 60 students each week", ["a1"])).toContain("NUMBER_NOT_IN_SOURCE");
    expect(reasonsOf("x1", "Resolved tickets for 40 students each week", ["a1"])).toEqual([]);
  });

  it("allows a year from the entry's dates", () => {
    expect(reasonsOf("x2", "Wrote Jest unit tests during the 2025 internship", ["a5"])).toEqual([]);
  });

  it("matches number words to digits in the source", () => {
    expect(reasonsOf("x1", "Wrote twelve how-to guides for the knowledge base", ["a2"])).toEqual([]);
  });

  it.each(["I wrote tests", "Wrote my tests", "Helped me ship", "We wrote tests", "Wrote our tests", "Helped us ship", "Mine was fast"])(
    "rejects a first-person pronoun: %s (PRONOUN)",
    (text) => {
      expect(reasonsOf("x2", text, ["a5"])).toContain("PRONOUN");
    },
  );

  it("does not treat US in capitals as a pronoun", () => {
    expect(reasonsOf("x2", "Wrote Jest unit tests for US shipments", ["a5"])).not.toContain("PRONOUN");
  });

  describe("tool and technology names (FR-008a)", () => {
    it.each([
      ["Deployed the dashboard with Kubernetes", "a4"],
      ["Built an internal dashboard and shipped it with Docker", "a4"],
      ["Built an internal dashboard and shipped it with docker", "a4"],
      ["Wrote unit tests with Cypress for the shipment tracking service", "a5"],
    ])("rejects a term absent from the sources and skills: %s", (text, source) => {
      expect(reasonsOf("x2", text, [source])).toContain("TERM_NOT_IN_PROFILE");
    });

    it("accepts terms from the cited accomplishment and entry", () => {
      expect(reasonsOf("x2", "Built an internal React and TypeScript dashboard", ["a4"])).toEqual([]);
      expect(reasonsOf("x2", "Wrote Jest unit tests at Sample Logistics Co", ["a5"])).toEqual([]);
      expect(reasonsOf("p1", "Designed the PostgreSQL schema and REST API in Node.js", ["a8"])).toEqual([]);
    });

    it("accepts a term from the Skills section even if the source doesn't name it", () => {
      expect(reasonsOf("x2", "Wrote unit tests in JavaScript with Jest", ["a5"])).toEqual([]);
      expect(reasonsOf("x2", "Tracked the fixes in Git", ["a6"])).toEqual([]);
    });

    it("never treats the opening verb as a term", () => {
      expect(reasonsOf("x2", "Fixed 15 bugs reported by the operations team", ["a6"])).toEqual([]);
    });

    it("lets a summary use any term from the profile, but not one outside it", () => {
      expect(verifySummary([{ text: "Computer Science student building React tools", sources: ["a4"] }], index).rejected).toEqual([]);
      const outside = verifySummary([{ text: "Computer Science student building Kubernetes tools", sources: ["a4"] }], index);
      expect(outside.rejected[0].reasons).toContain("TERM_NOT_IN_PROFILE");
    });
  });

  it("rejects a bullet over 250 characters (TOO_LONG)", () => {
    expect(reasonsOf("x2", `Wrote ${"tests ".repeat(50)}`, ["a5"])).toContain("TOO_LONG");
  });

  it("rejects the third bullet starting with the same verb, keeping the first two (VERB_REPEATED)", () => {
    const result = verifyEntries(
      [
        {
          ref: "x2",
          rank: 1,
          bullets: [
            { text: "Built a dashboard in React", sources: ["a4"] },
            { text: "Built Jest unit tests", sources: ["a5"] },
            { text: "Built fixes for reported bugs", sources: ["a6"] },
          ],
        },
      ],
      index,
    );
    expect(result.entries[0].bullets.map((b) => b.text)).toEqual(["Built a dashboard in React", "Built Jest unit tests"]);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0].reasons).toEqual(["VERB_REPEATED"]);
  });

  it("drops an entry reference that isn't an experience or project", () => {
    const result = verifyEntries([{ ref: "d1", rank: 1, bullets: [{ text: "Studied", sources: ["a1"] }] }], index);
    expect(result.entries).toEqual([]);
    expect(result.rejected[0].reasons).toContain("UNKNOWN_SOURCE");
  });
});

describe("verifySummary", () => {
  it("lets a summary sentence cite accomplishments from two entries (FR-014)", () => {
    const result = verifySummary([{ text: "Built React tools and led a 4-person student project", sources: ["a4", "a7"] }], index);
    expect(result.rejected).toEqual([]);
    expect(result.kept).toHaveLength(1);
  });

  it("checks numbers against every cited source", () => {
    const result = verifySummary([{ text: "Led 5 students and built tools", sources: ["a4", "a7"] }], index);
    expect(result.rejected[0].reasons).toContain("NUMBER_NOT_IN_SOURCE");
  });

  it("applies the other rules", () => {
    expect(verifySummary([{ text: "No sources here", sources: [] }], index).rejected[0].reasons).toContain("NO_SOURCE");
    expect(verifySummary([{ text: "I build tools", sources: ["a4"] }], index).rejected[0].reasons).toContain("PRONOUN");
    expect(verifySummary([{ text: "Built tools", sources: ["a99"] }], index).rejected[0].reasons).toContain("UNKNOWN_SOURCE");
  });
});

// The real provider wrote "(a6)" at the end of every bullet, and the number and
// tool-name checks rejected them all. Markers are stripped before checking.
describe("stripRefMarkers and cleanOutput", () => {
  it("removes citation markers in any of the shapes the model writes", () => {
    expect(stripRefMarkers("Fixed 15 bugs reported by the operations team (a6).")).toBe("Fixed 15 bugs reported by the operations team.");
    expect(stripRefMarkers("Fixed 15 bugs (a6, a7)")).toBe("Fixed 15 bugs");
    expect(stripRefMarkers("Fixed 15 bugs [a6]")).toBe("Fixed 15 bugs");
    expect(stripRefMarkers("Fixed 15 bugs (sources: a6; a7).")).toBe("Fixed 15 bugs.");
  });

  it("leaves ordinary parentheses and numbers alone", () => {
    expect(stripRefMarkers("Built a check-in form (React) used at 2 clinics")).toBe("Built a check-in form (React) used at 2 clinics");
    expect(stripRefMarkers("Raised coverage to 80% (from 40%)")).toBe("Raised coverage to 80% (from 40%)");
  });

  it("a bullet with a marker passes once cleaned, and the marker is gone", () => {
    const output = {
      analysis: { company: null, jobTitle: null, asksForGpa: false, requirements: [] },
      summary: [{ text: "Student developer (a6).", sources: ["a6"] }],
      entries: [{ ref: "x2", rank: 1, bullets: [{ text: "Fixed 15 bugs reported by the operations team (a6).", sources: ["a6"] }] }],
      skills: [],
      courses: [],
      suggestions: ["Add the tools you used (p1)."],
    };
    expect(verifyEntries(output.entries, index).rejected[0]?.reasons).toContain("NUMBER_NOT_IN_SOURCE");
    const cleaned = cleanOutput(output);
    const result = verifyEntries(cleaned.entries, index);
    expect(result.rejected).toEqual([]);
    expect(result.entries[0].bullets[0].text).toBe("Fixed 15 bugs reported by the operations team.");
    expect(cleaned.summary[0].text).toBe("Student developer.");
    expect(cleaned.suggestions[0]).toBe("Add the tools you used.");
  });
});
