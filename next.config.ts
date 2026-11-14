import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // The resume PDF embeds these fonts, read from disk at run time (feature 003,
  // research.md §R6), so file tracing must copy them into those functions.
  outputFileTracingIncludes: {
    "/api/resumes/**": ["./lib/resume/fonts/**/*"],
    "/resumes/**": ["./lib/resume/fonts/**/*"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
