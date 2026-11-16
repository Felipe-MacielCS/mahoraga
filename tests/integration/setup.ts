import { afterAll } from "vitest";
import { config } from "dotenv";

// Integration tests talk to the local Supabase stack (`npx supabase start`).
// In CI the variables come from the workflow environment instead.
config({ path: ".env.local", quiet: true });

// Scripted AI answers only (lib/ai/fake.ts), even when .env.local has a real key.
process.env.AI_PROVIDER = "fake";
process.env.AI_MODEL = "fake-model";

// Saved job-board fixtures only (feature 004); never a live job source.
process.env.JOB_SOURCES = "fake";
process.env.JOBS_AI_MODEL = "fake-model";

// The local database is shared with `npm run dev`: leave no fake postings or
// fake "fresh" source state behind, or the dev app would show them for 12 h.
afterAll(async () => {
  const { clearJobCache } = await import("../helpers/job-cache");
  await clearJobCache();
});
