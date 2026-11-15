import { describe, expect, it } from "vitest";
import { failedSourcesNotice, jobMessage } from "@/lib/jobs/messages";
import { JOB_ERROR_CODES } from "@/lib/jobs/result";
import { preferencesSchema } from "@/lib/jobs/schemas";
import { matchLevelWords } from "@/lib/jobs/constants";

// contracts/job-actions.md: preference validation and one message per code.

const prefs = (location: string, roleKinds: string[] = []) =>
  preferencesSchema.safeParse({ location, includeRemote: true, remoteOnly: false, roleKinds });

describe("preferencesSchema", () => {
  it("trims the location and treats empty as no location", () => {
    expect(prefs("  Example   City ").data?.location).toBe("Example City");
    expect(prefs("   ").data?.location).toBeNull();
  });

  it("refuses a 1-character or 101-character location", () => {
    expect(prefs("X").success).toBe(false);
    expect(prefs("x".repeat(101)).success).toBe(false);
    expect(prefs("NY").success).toBe(true);
  });

  it("accepts only the listed role kinds, each once", () => {
    expect(prefs("", ["internship", "internship", "contract"]).data?.roleKinds).toEqual(["internship", "contract"]);
    expect(prefs("", ["volunteer"]).success).toBe(false);
  });
});

describe("messages", () => {
  it("has a message for every code", () => {
    for (const code of JOB_ERROR_CODES) expect(jobMessage(code).length).toBeGreaterThan(10);
  });

  it("names the failed sources", () => {
    expect(failedSourcesNotice({ greenhouse: "ok", arbeitnow: "ROBOTS_DISALLOWED" })).toBe("Couldn't reach Arbeitnow. Results from the other sources are shown.");
    expect(failedSourcesNotice({ lever: "TIMEOUT", remoteok: "UNREACHABLE", arbeitnow: "ok" })).toContain("Lever and Remote OK");
    expect(failedSourcesNotice({ greenhouse: "ok" })).toBeNull();
  });

  it("puts the match level in words", () => {
    expect(matchLevelWords(75)).toBe("Strong match");
    expect(matchLevelWords(50)).toBe("Good match");
    expect(matchLevelWords(49)).toBe("Fair match");
  });
});
