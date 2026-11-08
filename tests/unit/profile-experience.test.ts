import { describe, expect, it } from "vitest";
import { accomplishmentsSchema, experienceSchema } from "@/lib/profile/schemas";

// User Story 3 (FR-017, FR-019, FR-020 to FR-022), research.md §R7.

const valid = {
  title: "Software Intern",
  organization: "Example Org",
  startMonth: "2024-03",
  endMonth: "",
  isCurrent: true,
  accomplishments: [{ text: "Built the thing" }],
};

function firstIssue(input: Record<string, unknown>) {
  const result = experienceSchema.safeParse(input);
  return result.success ? null : { code: result.error.issues[0].message, field: result.error.issues[0].path.join(".") };
}

describe("experienceSchema", () => {
  it("accepts a current role and stores months as first-of-month dates", () => {
    expect(experienceSchema.parse(valid)).toEqual({
      id: undefined,
      title: "Software Intern",
      organization: "Example Org",
      roleType: null,
      startMonth: "2024-03-01",
      endMonth: null,
      isCurrent: true,
      accomplishments: [{ id: undefined, text: "Built the thing" }],
    });
  });

  it("requires a title and an organization of 1 to 200 characters", () => {
    expect(firstIssue({ ...valid, title: "  " })).toEqual({ code: "REQUIRED", field: "title" });
    expect(firstIssue({ ...valid, organization: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "organization" });
  });

  it("keeps the kind of role as typed, trimmed, up to 50 characters", () => {
    expect(experienceSchema.parse({ ...valid, roleType: "  Volunteer " }).roleType).toBe("Volunteer");
    expect(firstIssue({ ...valid, roleType: "a".repeat(51) })).toEqual({ code: "TOO_LONG", field: "roleType" });
  });

  it("requires a start month", () => {
    expect(firstIssue({ ...valid, startMonth: "" })).toEqual({ code: "REQUIRED", field: "startMonth" });
    expect(firstIssue({ ...valid, startMonth: "March" })).toEqual({ code: "INVALID_MONTH", field: "startMonth" });
  });

  it("ignores the end month of a current role", () => {
    expect(experienceSchema.parse({ ...valid, endMonth: "2025-01" }).endMonth).toBeNull();
  });

  it("requires an end month when the role is not current", () => {
    expect(firstIssue({ ...valid, isCurrent: false })).toEqual({ code: "REQUIRED", field: "endMonth" });
    expect(experienceSchema.parse({ ...valid, isCurrent: false, endMonth: "2024-08" }).endMonth).toBe("2024-08-01");
  });

  it("refuses an end month before the start month", () => {
    expect(firstIssue({ ...valid, isCurrent: false, endMonth: "2024-02" })).toEqual({
      code: "END_BEFORE_START",
      field: "endMonth",
    });
    expect(firstIssue({ ...valid, isCurrent: false, endMonth: "2024-03" })).toBeNull();
  });

  it("refuses an id that is not a uuid", () => {
    expect(firstIssue({ ...valid, id: "123" })).toEqual({ code: "NOT_FOUND", field: "id" });
  });
});

describe("accomplishmentsSchema", () => {
  it("needs at least one non-empty accomplishment", () => {
    for (const rows of [[], [{ text: "   " }]]) {
      const result = accomplishmentsSchema.safeParse(rows);
      expect(result.success ? null : result.error.issues[0].message).toBe("ACCOMPLISHMENT_REQUIRED");
    }
  });

  it("drops blank rows and keeps the ids of existing ones", () => {
    const id = "6f1c2c1e-8f0a-4b8e-9a51-0c1d2e3f4a5b";
    expect(accomplishmentsSchema.parse([{ id, text: " Kept " }, { id: "", text: "" }, { text: "New" }])).toEqual([
      { id, text: "Kept" },
      { id: undefined, text: "New" },
    ]);
  });

  it("limits each one to 500 characters, naming its row", () => {
    const result = accomplishmentsSchema.safeParse([{ text: "ok" }, { text: "a".repeat(501) }]);
    expect(result.success ? null : { code: result.error.issues[0].message, path: result.error.issues[0].path.join(".") }).toEqual({
      code: "TOO_LONG",
      path: "1.text",
    });
  });

  it("allows at most 30", () => {
    const rows = Array.from({ length: 31 }, (_, i) => ({ text: `Item ${i}` }));
    const result = accomplishmentsSchema.safeParse(rows);
    expect(result.success ? null : result.error.issues[0].message).toBe("LIMIT_REACHED");
    expect(accomplishmentsSchema.safeParse(rows.slice(0, 30)).success).toBe(true);
  });
});
