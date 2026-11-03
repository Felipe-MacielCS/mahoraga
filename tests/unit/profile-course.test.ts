import { describe, expect, it } from "vitest";
import { compareTerms, normalizeTerm } from "@/lib/profile/terms";
import { confirmCoursesSchema, courseSchema } from "@/lib/profile/schemas";

// User Story 7 (FR-019b), contracts/profile-actions.md "Transcript".

const educationId = "6f1c2c1e-8f0a-4b8e-9a51-0c1d2e3f4a5b";
const valid = { educationId, title: "Intro to Programming", term: "Fall 2025" };

function firstIssue(input: Record<string, unknown>) {
  const result = courseSchema.safeParse(input);
  return result.success ? null : { code: result.error.issues[0].message, field: result.error.issues[0].path.join(".") };
}

describe("courseSchema", () => {
  it("needs a title and a term; no grade means in progress", () => {
    expect(courseSchema.parse(valid)).toEqual({
      id: undefined,
      educationId,
      code: null,
      title: "Intro to Programming",
      term: "Fall 2025",
      grade: null,
      credits: null,
    });
  });

  it("limits title to 200, term to 50 and code to 20 characters", () => {
    expect(firstIssue({ ...valid, title: "" })).toEqual({ code: "REQUIRED", field: "title" });
    expect(firstIssue({ ...valid, title: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "title" });
    expect(firstIssue({ ...valid, term: "a".repeat(51) })).toEqual({ code: "TOO_LONG", field: "term" });
    expect(firstIssue({ ...valid, code: "a".repeat(21) })).toEqual({ code: "TOO_LONG", field: "code" });
  });

  it("accepts only the listed grades", () => {
    for (const grade of ["A+", "B-", "F", "Pass", "Fail", "Withdrawn"]) expect(firstIssue({ ...valid, grade })).toBeNull();
    expect(firstIssue({ ...valid, grade: "92" })).toEqual({ code: "INVALID_GRADE", field: "grade" });
    expect(firstIssue({ ...valid, grade: "a" })).toEqual({ code: "INVALID_GRADE", field: "grade" });
  });

  it("accepts credits from 0 to 99.99", () => {
    expect(courseSchema.parse({ ...valid, credits: "3.5" }).credits).toBe(3.5);
    expect(courseSchema.parse({ ...valid, credits: "0" }).credits).toBe(0);
    for (const credits of ["100", "-1", "3.555", "three"]) {
      expect(firstIssue({ ...valid, credits })).toEqual({ code: "INVALID_CREDITS", field: "credits" });
    }
  });

  it("needs a school", () => {
    expect(firstIssue({ ...valid, educationId: "" })).toEqual({ code: "SCHOOL_REQUIRED", field: "educationId" });
  });
});

describe("confirmCoursesSchema", () => {
  it("names the row and field of the first bad row", () => {
    const result = confirmCoursesSchema.safeParse({
      educationId,
      courses: [
        { title: "Good", term: "Fall 2025" },
        { title: "Bad", term: "" },
      ],
    });
    expect(result.success ? null : result.error.issues[0].path.join(".")).toBe("courses.1.term");
  });
});

describe("terms", () => {
  it("reads a season and year in either order", () => {
    expect(normalizeTerm("2026 spring")).toBe("Spring 2026");
    expect(normalizeTerm("Fall 2025")).toBe("Fall 2025");
    expect(normalizeTerm("Autumn")).toBeNull();
  });

  it("sorts terms oldest first, unknown terms last", () => {
    expect(["Fall 2025", "Other", "Spring 2025", "Winter 2026"].sort(compareTerms)).toEqual([
      "Spring 2025",
      "Fall 2025",
      "Winter 2026",
      "Other",
    ]);
  });
});
