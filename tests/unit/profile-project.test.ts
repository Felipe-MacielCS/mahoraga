import { describe, expect, it } from "vitest";
import { projectSchema, skillSchema } from "@/lib/profile/schemas";

// User Story 5 (FR-019, FR-019i) and the skill fields of User Story 6.

const valid = { name: "Resume Builder", skills: [], accomplishments: [{ text: "Shipped it" }] };

function firstIssue(input: Record<string, unknown>) {
  const result = projectSchema.safeParse(input);
  return result.success ? null : { code: result.error.issues[0].message, field: result.error.issues[0].path.join(".") };
}

describe("projectSchema", () => {
  it("needs a name of 1 to 200 characters and allows a role up to 200", () => {
    expect(firstIssue({ ...valid, name: " " })).toEqual({ code: "REQUIRED", field: "name" });
    expect(firstIssue({ ...valid, name: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "name" });
    expect(firstIssue({ ...valid, role: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "role" });
  });

  it("allows optional months but not an end before the start", () => {
    expect(projectSchema.parse(valid)).toMatchObject({ startMonth: null, endMonth: null });
    expect(firstIssue({ ...valid, startMonth: "2025-06", endMonth: "2025-01" })).toEqual({
      code: "END_BEFORE_START",
      field: "endMonth",
    });
  });

  it("normalizes the link and refuses one that is not a web address", () => {
    expect(projectSchema.parse({ ...valid, url: "example.dev/app" }).url).toBe("https://example.dev/app");
    expect(firstIssue({ ...valid, url: "not a link" })).toEqual({ code: "INVALID_URL", field: "url" });
  });

  it("needs at least one accomplishment", () => {
    expect(firstIssue({ ...valid, accomplishments: [] })).toEqual({ code: "ACCOMPLISHMENT_REQUIRED", field: "accomplishments" });
  });

  it("keeps skill names trimmed, without blanks or repeats", () => {
    expect(projectSchema.parse({ ...valid, skills: [" React ", "react", "", "Python"] }).skills).toEqual(["React", "Python"]);
  });

  it("limits skills to 50 per project and each name to 100 characters", () => {
    expect(firstIssue({ ...valid, skills: Array.from({ length: 51 }, (_, i) => `Skill ${i}`) })).toEqual({
      code: "LIMIT_REACHED",
      field: "skills",
    });
    expect(firstIssue({ ...valid, skills: ["a".repeat(101)] })).toEqual({ code: "TOO_LONG", field: "skills.0" });
  });
});

describe("skillSchema", () => {
  it("needs a name of 1 to 100 characters and allows a category up to 50", () => {
    expect(skillSchema.parse({ name: " Python ", category: "" })).toEqual({ name: "Python", category: null });
    expect(skillSchema.safeParse({ name: "" }).success).toBe(false);
    expect(skillSchema.safeParse({ name: "a".repeat(101) }).success).toBe(false);
    expect(skillSchema.safeParse({ name: "Python", category: "a".repeat(51) }).success).toBe(false);
  });
});
