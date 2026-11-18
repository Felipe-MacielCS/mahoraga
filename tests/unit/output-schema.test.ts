import { describe, expect, it } from "vitest";
import { outputSchema, replacementsSchema } from "@/lib/resume/output-schema";
import { readAnswer } from "../helpers/resume-profile";

// contracts/ai-interface.md §Output: what the model may return.

type Answer = { entries: { bullets: unknown[] }[]; courses: string[] } & Record<string, unknown>;

const clean = () => structuredClone(readAnswer("clean")) as Answer;

describe("outputSchema", () => {
  it.each(["clean", "fabricated-number", "too-long", "certification", "injection", "all-rejected"])("parses the %s answer", (name) => {
    expect(outputSchema.safeParse(readAnswer(name)).success).toBe(true);
  });

  it("refuses extra fields", () => {
    expect(outputSchema.safeParse({ ...clean(), headings: ["Experience"] }).success).toBe(false);
  });

  it("refuses a bullet over 400 characters", () => {
    const answer = clean();
    answer.entries[0].bullets[0] = { text: "x".repeat(401), sources: ["a4"] };
    expect(outputSchema.safeParse(answer).success).toBe(false);
  });

  it("refuses 7 bullets in one entry", () => {
    const answer = clean();
    answer.entries[0].bullets = Array.from({ length: 7 }, () => ({ text: "Built", sources: ["a4"] }));
    expect(outputSchema.safeParse(answer).success).toBe(false);
  });

  it("refuses a ninth course", () => {
    const answer = clean();
    answer.courses = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9"];
    expect(outputSchema.safeParse(answer).success).toBe(false);
  });
});

describe("replacementsSchema", () => {
  it("parses the retry answer", () => {
    expect(replacementsSchema.safeParse(readAnswer("retry-fabricated-number")).success).toBe(true);
  });
});
