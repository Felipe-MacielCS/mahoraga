import { describe, expect, it } from "vitest";
import { skillKey } from "@/lib/profile/skill-key";

// FR-019a, research.md §R9: one skill per name, whatever the case or spacing.

describe("skillKey", () => {
  it("trims, lowercases and collapses inner spaces", () => {
    expect(skillKey("  React  JS ")).toBe("react js");
  });

  it("treats different capitalization as the same skill", () => {
    expect(skillKey("REACT")).toBe(skillKey("react"));
  });

  it("refuses a name that is only spaces", () => {
    expect(() => skillKey("   ")).toThrow("REQUIRED");
  });
});
