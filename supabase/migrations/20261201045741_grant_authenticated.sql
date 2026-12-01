-- The app queries as the `authenticated` role (db/client.ts withRls), and row
-- level security decides which rows each user sees. A local Supabase grants
-- that role table access by default; a hosted project with "Grant API access
-- to new tables automatically" turned off does not, so every query failed with
-- "permission denied". Grant it explicitly so both behave the same.
-- `anon` gets nothing: the app never queries as a signed-out visitor.
GRANT USAGE ON SCHEMA public TO authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
