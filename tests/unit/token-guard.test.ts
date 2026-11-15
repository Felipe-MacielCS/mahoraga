import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Enforces contracts/design-tokens.md §2: screens use design tokens only.

type Scope = "screen" | "ui";

const ARBITRARY_VALUE = /[\w:.-]+-\[[^\]]*\]/g;
const ALLOWED_UI_ARBITRARY = /-\[length:var\(--border-w\)\]$/;
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/g;
const INLINE_STYLE = /style=\{\{[^}]*\b(?:color|background\w*|margin\w*|padding\w*|gap|font\w*|width|height|top|left|right|bottom|inset|border\w*)\s*:/g;
const FAINT_TEXT = /\btext-fg-3\b/g;

export function findTokenViolations(source: string, scope: Scope): string[] {
  const problems: string[] = [];
  for (const match of source.match(ARBITRARY_VALUE) ?? []) {
    if (scope === "ui" && ALLOWED_UI_ARBITRARY.test(match)) continue;
    problems.push(`arbitrary value "${match}"`);
  }
  for (const match of source.match(RAW_COLOR) ?? []) problems.push(`raw color "${match}"`);
  for (const match of source.match(INLINE_STYLE) ?? []) problems.push(`inline style "${match}"`);
  for (const match of source.match(FAINT_TEXT) ?? []) problems.push(`"${match}" fails AA contrast as text`);
  return problems;
}

const scopes: Array<[Scope, string[]]> = [
  ["screen", ["app/**/*.tsx", "components/auth/**/*.tsx", "components/profile/**/*.tsx", "components/resume/**/*.tsx", "components/jobs/**/*.tsx"]],
  ["ui", ["components/ui/**/*.tsx"]],
];

describe("token guard", () => {
  it("flags off-system values", () => {
    expect(findTokenViolations(`<div className="p-[13px]" />`, "screen")).toHaveLength(1);
    expect(findTokenViolations(`<div className="text-[#ff0000]" />`, "screen").length).toBeGreaterThan(0);
    expect(findTokenViolations(`<p style={{ color: "red" }} />`, "screen")).toHaveLength(1);
    expect(findTokenViolations(`<p className="text-fg-3" />`, "ui")).toHaveLength(1);
    expect(findTokenViolations(`<b className="border-[length:var(--border-w)]" />`, "screen")).toHaveLength(1);
  });

  it("allows tokens and the outline width in shared components", () => {
    expect(findTokenViolations(`<b className="p-5 text-fg-2 bg-brand" />`, "screen")).toEqual([]);
    expect(findTokenViolations(`<b className="border-[length:var(--border-w)]" />`, "ui")).toEqual([]);
  });

  for (const [scope, patterns] of scopes) {
    const files = patterns.flatMap((pattern) => globSync(pattern));
    for (const file of files) {
      it(`${file} uses design tokens only`, () => {
        expect(findTokenViolations(readFileSync(file, "utf8"), scope)).toEqual([]);
      });
    }
  }
});
