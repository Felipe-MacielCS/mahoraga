import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local", quiet: true });

// Drizzle only writes migration files. The Supabase CLI applies them
// (`supabase start` / `supabase db reset` locally and in CI, `supabase db push`
// for the hosted project), so never run `drizzle-kit migrate`.
export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./supabase/migrations",
  schemaFilter: ["public"],
  entities: { roles: { provider: "supabase" } },
  migrations: { prefix: "supabase" },
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
