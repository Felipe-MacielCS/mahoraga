import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MatchScore, segmentsOn } from "@/components/ui/MatchScore";

// FR-015, research.md §R10: the eight-segment meter with the level in words,
// so color is never the only signal.

const render = (value: number, label?: string) => renderToStaticMarkup(createElement(MatchScore, { value, label }));

describe("MatchScore", () => {
  it("is a meter from 0 to 100 with the value", () => {
    const html = render(82);
    expect(html).toContain('role="meter"');
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');
    expect(html).toContain('aria-valuenow="82"');
  });

  it("names the level in words in its accessible label and visible text", () => {
    expect(render(82)).toContain('aria-label="Match: 82%, Strong match"');
    expect(render(60)).toContain("Good match");
    expect(render(30)).toContain("Fair match");
  });

  it("lights one segment per 12.5 points", () => {
    expect(segmentsOn(0)).toBe(0);
    expect(segmentsOn(50)).toBe(4);
    expect(segmentsOn(100)).toBe(8);
    expect(render(50).match(/data-on="true"/g)).toHaveLength(4);
  });

  it("clamps out-of-range values", () => {
    expect(render(140)).toContain('aria-valuenow="100"');
    expect(render(-5)).toContain('aria-valuenow="0"');
  });
});
