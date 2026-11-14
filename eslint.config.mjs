import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated or third-party output:
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    "supabase/.temp/**",
    "design/**",
  ]),
  // Principle IV: only lib/ai/ may talk to an AI provider (contracts/ai-interface.md).
  {
    files: ["**/*.{ts,tsx,mjs,js}"],
    ignores: ["lib/ai/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "openai", message: "Use getAiClient() from @/lib/ai." },
            { name: "groq-sdk", message: "Use getAiClient() from @/lib/ai." },
            { name: "@google/genai", message: "Use getAiClient() from @/lib/ai." },
          ],
          patterns: [{ group: ["@ai-sdk/*"], message: "Use getAiClient() from @/lib/ai." }],
        },
      ],
    },
  },
]);

export default eslintConfig;
