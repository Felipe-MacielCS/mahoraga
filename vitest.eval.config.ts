import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// `npm run eval:tailor` only (specs/003-resume-tailoring/research.md §R5): the
// prompt evaluation against the real AI provider. Never part of `npm test`.
config({ path: ".env.local", quiet: true });

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": root,
      "server-only": `${root}tests/stubs/server-only.ts`,
    },
  },
  test: {
    include: ["scripts/eval-tailor.eval.ts"],
    environment: "node",
    testTimeout: 20 * 60_000,
  },
});
