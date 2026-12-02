import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// Feature 004's manual scripts only: `npm run check:job-sources` (the live
// job sources, research.md §R9) and `npm run eval:jobs` (the review prompt
// against the real AI provider, contracts/job-review.md). Never part of
// `npm test` and never in CI.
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
    include: ["scripts/check-job-sources.eval.ts", "scripts/eval-jobs.eval.ts"],
    environment: "node",
    testTimeout: 10 * 60_000,
  },
});
