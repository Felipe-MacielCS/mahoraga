import { describe, expect, it } from "vitest";
import { educationSchema } from "@/lib/profile/schemas";

// User Story 4 (FR-018, FR-018a), research.md §R7.

const valid = { school: "Example University", credential: "B.S." };

function firstIssue(input: Record<string, unknown>) {
  const result = educationSchema.safeParse(input);
  return result.success ? null : { code: result.error.issues[0].message, field: result.error.issues[0].path.join(".") };
}

describe("educationSchema", () => {
  it("needs only a school and a credential", () => {
    expect(educationSchema.parse(valid)).toEqual({
      id: undefined,
      school: "Example University",
      credential: "B.S.",
      fieldOfStudy: null,
      startMonth: null,
      endMonth: null,
      gpa: null,
      gpaScale: null,
      honors: null,
    });
  });

  it("limits the text fields to 200 characters", () => {
    expect(firstIssue({ ...valid, school: "" })).toEqual({ code: "REQUIRED", field: "school" });
    expect(firstIssue({ ...valid, credential: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "credential" });
    expect(firstIssue({ ...valid, fieldOfStudy: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "fieldOfStudy" });
    expect(firstIssue({ ...valid, honors: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "honors" });
  });

  it("allows optional months but not an end before the start", () => {
    expect(educationSchema.parse({ ...valid, endMonth: "2027-05" }).endMonth).toBe("2027-05-01");
    expect(firstIssue({ ...valid, startMonth: "2023-09", endMonth: "2023-05" })).toEqual({
      code: "END_BEFORE_START",
      field: "endMonth",
    });
  });

  it("needs a scale with a GPA", () => {
    expect(firstIssue({ ...valid, gpa: "3.5" })).toEqual({ code: "GPA_SCALE_REQUIRED", field: "gpaScale" });
  });

  it("refuses a GPA over the scale or with more than 2 decimals", () => {
    expect(firstIssue({ ...valid, gpa: "4.5", gpaScale: "4.0" })).toEqual({ code: "INVALID_GPA", field: "gpa" });
    expect(firstIssue({ ...valid, gpa: "3.857", gpaScale: "4.0" })).toEqual({ code: "INVALID_GPA", field: "gpa" });
    expect(firstIssue({ ...valid, gpa: "three", gpaScale: "4.0" })).toEqual({ code: "INVALID_GPA", field: "gpa" });
  });

  it("accepts a GPA within its scale, kept as entered", () => {
    expect(educationSchema.parse({ ...valid, gpa: "9.2", gpaScale: "10.0" })).toMatchObject({ gpa: 9.2, gpaScale: 10 });
    expect(educationSchema.parse({ ...valid, gpa: "3.85", gpaScale: "4.0" })).toMatchObject({ gpa: 3.85, gpaScale: 4 });
  });

  it("accepts only the listed scales", () => {
    for (const scale of ["4.0", "4.3", "5.0", "10.0"]) {
      expect(firstIssue({ ...valid, gpa: "3", gpaScale: scale })).toBeNull();
    }
    expect(firstIssue({ ...valid, gpa: "3", gpaScale: "6.0" })).toEqual({ code: "INVALID_GPA", field: "gpaScale" });
  });

  it("drops a scale chosen without a GPA", () => {
    expect(educationSchema.parse({ ...valid, gpaScale: "4.0" }).gpaScale).toBeNull();
  });
});
