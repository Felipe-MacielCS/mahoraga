import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Principle IV, contracts/ai-interface.md: only lib/ai/ talks to AI
// providers. Feature code goes through getAiClient().

const FORBIDDEN = [
  /api\.groq\.com/,
  /generativelanguage\.googleapis\.com/,
  /from\s+["']openai["']/,
  /from\s+["']groq-sdk["']/,
  /from\s+["']@google\/genai["']/,
  /from\s+["']@ai-sdk\//,
];

const files = globSync("{app,components,db,lib,scripts}/**/*.{ts,tsx}").filter(
  (file) => !file.replaceAll("\\", "/").startsWith("lib/ai/"),
);

describe("AI provider boundary", () => {
  it("finds files to check", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files)("%s does not reach an AI provider directly", (file) => {
    const source = readFileSync(file, "utf8");
    for (const pattern of FORBIDDEN) expect(source).not.toMatch(pattern);
  });
});
