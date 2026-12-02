import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run start",
    url: "http://localhost:3000",
    // Never reuse a running server: one started by hand may use a real AI
    // provider (AI_PROVIDER=groq) and spend its free quota. Stop `npm run dev`
    // before running the e2e suite.
    reuseExistingServer: false,
    timeout: 240_000,
    // Scripted AI answers and saved job-board fixtures only, even when
    // .env.local has a real key or JOB_SOURCES=live.
    env: { AI_PROVIDER: "fake", AI_MODEL: "fake-model", JOB_SOURCES: "fake", JOBS_AI_MODEL: "fake-model" },
  },
});
