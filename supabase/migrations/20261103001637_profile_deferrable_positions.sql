-- Custom SQL migration file, put your code below! --
-- User-set order of projects and skills (specs/002-user-profile research.md §R8).
-- Positions are unique per user, but checked at commit time so a move can swap
-- two positions inside one transaction. Drizzle can't declare deferrable
-- constraints, so they live here.
ALTER TABLE "project_entries"
  ADD CONSTRAINT "project_entries_user_id_position_key"
  UNIQUE ("user_id", "position") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "skills"
  ADD CONSTRAINT "skills_user_id_position_key"
  UNIQUE ("user_id", "position") DEFERRABLE INITIALLY DEFERRED;
