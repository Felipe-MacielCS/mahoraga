import { describe, expect, it } from "vitest";
import { advance, canVisit, nextStep, previousStep, STEPS, stepLabel } from "@/lib/profile/setup-steps";

// Setup progress rules (data-model.md "State: setup progress", FR-010, FR-012a).

describe("STEPS", () => {
  it("lists the six steps in setup order", () => {
    expect(STEPS).toEqual(["contact", "experience", "education", "projects", "skills", "transcript"]);
  });

  it("has a label for each step", () => {
    expect(STEPS.map(stepLabel)).toEqual(["Contact", "Experience", "Education", "Projects", "Skills", "Transcript"]);
  });
});

describe("nextStep and previousStep", () => {
  it("returns the following step, and null after transcript", () => {
    expect(nextStep("contact")).toBe("experience");
    expect(nextStep("skills")).toBe("transcript");
    expect(nextStep("transcript")).toBeNull();
  });

  it("returns the step before, and null before contact", () => {
    expect(previousStep("experience")).toBe("contact");
    expect(previousStep("contact")).toBeNull();
  });
});

describe("advance", () => {
  const start = { setupStep: "experience", skippedSteps: [] as string[] } as const;

  it("Next moves to the following step", () => {
    expect(advance(start, "experience", false)).toEqual({ setupStep: "education", skippedSteps: [] });
  });

  it("Skip moves on and records the step as skipped", () => {
    expect(advance(start, "experience", true)).toEqual({ setupStep: "education", skippedSteps: ["experience"] });
  });

  it("Next on a skipped step removes it from the skipped list", () => {
    const progress = { setupStep: "projects", skippedSteps: ["experience", "education"] };
    expect(advance(progress, "experience", false)).toEqual({ setupStep: "projects", skippedSteps: ["education"] });
  });

  it("never moves the reached step backwards", () => {
    const progress = { setupStep: "skills", skippedSteps: [] };
    expect(advance(progress, "experience", true)).toEqual({ setupStep: "skills", skippedSteps: ["experience"] });
  });

  it("does not record a step twice", () => {
    const progress = { setupStep: "education", skippedSteps: ["experience"] };
    expect(advance(progress, "experience", true).skippedSteps).toEqual(["experience"]);
  });

  it("keeps skipped steps in setup order", () => {
    const progress = { setupStep: "projects", skippedSteps: ["education"] };
    expect(advance(progress, "projects", true).skippedSteps).toEqual(["education", "projects"]);
    expect(advance({ setupStep: "projects", skippedSteps: ["projects"] }, "education", true).skippedSteps).toEqual([
      "education",
      "projects",
    ]);
  });

  it("stays on transcript after the last step", () => {
    const progress = { setupStep: "transcript", skippedSteps: [] };
    expect(advance(progress, "transcript", true)).toEqual({ setupStep: "transcript", skippedSteps: ["transcript"] });
    expect(advance(progress, "transcript", false)).toEqual({ setupStep: "transcript", skippedSteps: [] });
  });

  it("refuses to skip contact (FR-010)", () => {
    expect(() => advance(start, "contact", true)).toThrow();
  });

  it("refuses a step after the one reached", () => {
    expect(() => advance(start, "projects", false)).toThrow();
  });
});

describe("canVisit", () => {
  it("allows earlier steps and the reached one", () => {
    expect(canVisit("contact", "education")).toBe(true);
    expect(canVisit("education", "education")).toBe(true);
  });

  it("refuses later steps", () => {
    expect(canVisit("skills", "education")).toBe(false);
    expect(canVisit("experience", "contact")).toBe(false);
  });
});
