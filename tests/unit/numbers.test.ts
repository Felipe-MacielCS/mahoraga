import { describe, expect, it } from "vitest";
import { numberTokens } from "@/lib/resume/numbers";

// research.md §R4: the tokens a bullet's numbers are compared by.

const tokens = (text: string) => [...numberTokens(text)].sort();

describe("numberTokens", () => {
  it("treats thousands separators as the same number", () => {
    expect(tokens("served 1,000 users")).toEqual(["1000"]);
    expect(tokens("served 1000 users")).toEqual(["1000"]);
  });

  it("keeps percent, k and m suffixes and decimals", () => {
    expect(tokens("cut costs 40% and saved $5k over 3.5 months, about 2m rows")).toEqual(["2m", "3.5", "40%", "5k"]);
  });

  it("finds years and numbers inside words like 4-person", () => {
    expect(tokens("led a 4-person team in 2024")).toEqual(["2024", "4"]);
  });

  it("turns number words into digits", () => {
    expect(tokens("wrote twelve guides for a dozen teams")).toEqual(["12"]);
    expect(tokens("three hundred tickets")).toEqual(["100", "3"]);
  });

  it("ignores text with no numbers, including 'one' as a word", () => {
    expect(tokens("Built dashboards in React and one of the services")).toEqual([]);
  });

  it("gives tokens for a month only with its year", () => {
    expect(tokens("since May")).toEqual([]);
    expect(tokens("since May 2025")).toEqual(["2025"]);
  });
});
