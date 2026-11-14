import { describe, expect, it } from "vitest";
import { monthField, optionalMonth, optionalText, requiredText } from "@/lib/profile/text";

// Building blocks for every profile schema (tasks.md T017; spec Edge Cases
// "Leading and trailing spaces" and "Very long text"; Assumptions: month and year).

const issue = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? null : result.error?.issues[0].message;

describe("requiredText", () => {
  const name = requiredText(200);

  it("trims surrounding spaces", () => {
    expect(name.parse("  Avery Example  ")).toBe("Avery Example");
  });

  it("treats empty and spaces-only values as missing", () => {
    expect(issue(name.safeParse(""))).toBe("REQUIRED");
    expect(issue(name.safeParse("    "))).toBe("REQUIRED");
    expect(issue(name.safeParse(undefined))).toBe("REQUIRED");
  });

  it("refuses text over the limit and accepts text at it", () => {
    expect(name.safeParse("a".repeat(200)).success).toBe(true);
    expect(issue(name.safeParse("a".repeat(201)))).toBe("TOO_LONG");
  });

  it("counts the limit after trimming", () => {
    expect(name.safeParse(`  ${"a".repeat(200)}  `).success).toBe(true);
  });
});

describe("optionalText", () => {
  const honors = optionalText(200);

  it("turns empty, spaces-only and missing values into null", () => {
    expect(honors.parse("")).toBeNull();
    expect(honors.parse("   ")).toBeNull();
    expect(honors.parse(undefined)).toBeNull();
    expect(honors.parse(null)).toBeNull();
  });

  it("trims and keeps real values", () => {
    expect(honors.parse("  Cum laude ")).toBe("Cum laude");
  });

  it("refuses text over the limit", () => {
    expect(issue(honors.safeParse("a".repeat(201)))).toBe("TOO_LONG");
  });
});

describe("monthField", () => {
  it("turns YYYY-MM into the first day of that month", () => {
    expect(monthField.parse("2025-09")).toBe("2025-09-01");
    expect(monthField.parse(" 2026-12 ")).toBe("2026-12-01");
  });

  it("is required", () => {
    expect(issue(monthField.safeParse(""))).toBe("REQUIRED");
    expect(issue(monthField.safeParse(undefined))).toBe("REQUIRED");
  });

  it("refuses values that are not a month", () => {
    for (const bad of ["2025-13", "2025-1", "2025-00", "25-09", "2025/09", "September 2025", "2025-09-15"]) {
      expect(issue(monthField.safeParse(bad))).toBe("INVALID_MONTH");
    }
  });
});

describe("optionalMonth", () => {
  it("is null when empty and a first-of-month date otherwise", () => {
    expect(optionalMonth.parse("")).toBeNull();
    expect(optionalMonth.parse(undefined)).toBeNull();
    expect(optionalMonth.parse("2027-05")).toBe("2027-05-01");
  });

  it("still refuses a malformed month", () => {
    expect(issue(optionalMonth.safeParse("2027-5"))).toBe("INVALID_MONTH");
  });
});
