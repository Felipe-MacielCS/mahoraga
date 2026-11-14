import { describe, expect, it } from "vitest";
import { type ModelOutput, outputSchema } from "@/lib/resume/output-schema";
import { buildReport } from "@/lib/resume/report";
import { readAnswer } from "../helpers/resume-profile";

// User Story 2, FR-025 to FR-027: the report lists what the profile shows no
// evidence of, and what Mahoraga can't check, without claiming anything.

const answer = (name: string) => outputSchema.parse(readAnswer(name));

function withRequirements(requirements: ModelOutput["analysis"]["requirements"]): ModelOutput {
  const output = answer("clean");
  output.analysis.requirements = requirements;
  return output;
}

describe("buildReport", () => {
  it("lists requirements with no evidence as unmet, with their kind (FR-025)", () => {
    const report = buildReport(answer("clean"));
    expect(report.unmet).toEqual([{ text: "Experience with Docker", kind: "preferred", category: "skill" }]);
  });

  it("puts certification, license, work authorization, clearance and location under not checked (FR-026)", () => {
    const report = buildReport(answer("certification"));
    expect(report.notChecked).toEqual([
      { text: "CompTIA Security+ certification required", category: "certification" },
      { text: "Must be authorized to work in the US without sponsorship", category: "work_authorization" },
    ]);
    expect(report.unmet).toEqual([{ text: "Familiarity with SIEM tools such as Splunk", kind: "required", category: "skill" }]);
  });

  it("never lists a not-checked category as unmet, whatever the model's evidence says", () => {
    const report = buildReport(
      withRequirements([
        { text: "Valid driver's license", kind: "hard", category: "license", evidence: "strong", refs: [] },
        { text: "Secret clearance", kind: "hard", category: "clearance", evidence: "none", refs: [] },
        { text: "On-site in Example City", kind: "hard", category: "location", evidence: "partial", refs: [] },
      ]),
    );
    expect(report.unmet).toEqual([]);
    expect(report.notChecked.map((item) => item.category)).toEqual(["license", "clearance", "location"]);
  });

  it("leaves out requirements with strong or partial evidence", () => {
    const report = buildReport(
      withRequirements([
        { text: "TypeScript", kind: "required", category: "skill", evidence: "strong", refs: ["s1"] },
        { text: "SQL", kind: "preferred", category: "skill", evidence: "partial", refs: ["s4"] },
      ]),
    );
    expect(report).toMatchObject({ unmet: [], notChecked: [] });
  });

  it("keeps suggestions as plain text, at most 6", () => {
    const output = answer("clean");
    output.suggestions = ["<b>Add Docker</b>", "two", "three", "four", "five", "six"];
    const report = buildReport(output);
    expect(report.suggestions).toHaveLength(6);
    expect(report.suggestions[0]).toBe("<b>Add Docker</b>");
  });

  it("drops duplicate and blank entries", () => {
    const report = buildReport(
      withRequirements([
        { text: "Docker", kind: "preferred", category: "skill", evidence: "none", refs: [] },
        { text: " Docker ", kind: "preferred", category: "skill", evidence: "none", refs: [] },
        { text: "  ", kind: "required", category: "skill", evidence: "none", refs: [] },
      ]),
    );
    expect(report.unmet).toEqual([{ text: "Docker", kind: "preferred", category: "skill" }]);
  });
});
