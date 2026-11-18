CREATE TABLE "found_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"search_id" uuid NOT NULL,
	"rank" integer NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"company" text NOT NULL,
	"location" text,
	"remote" boolean NOT NULL,
	"role_kind" text,
	"posted_at" timestamp with time zone NOT NULL,
	"url" text NOT NULL,
	"description" text NOT NULL,
	"code_score" integer NOT NULL,
	"fit" integer,
	"match_level" integer NOT NULL,
	"matches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"gaps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reason" text,
	"reviewed" boolean NOT NULL,
	CONSTRAINT "found_jobs_source_valid" CHECK ("found_jobs"."source" in ('greenhouse', 'lever', 'remoteok', 'arbeitnow')),
	CONSTRAINT "found_jobs_title_length" CHECK (length(trim("found_jobs"."title")) > 0 and length("found_jobs"."title") <= 300),
	CONSTRAINT "found_jobs_company_length" CHECK (length(trim("found_jobs"."company")) > 0 and length("found_jobs"."company") <= 200),
	CONSTRAINT "found_jobs_location_length" CHECK (length("found_jobs"."location") <= 200),
	CONSTRAINT "found_jobs_role_kind_valid" CHECK ("found_jobs"."role_kind" in ('internship', 'part_time', 'full_time', 'contract')),
	CONSTRAINT "found_jobs_url_https" CHECK ("found_jobs"."url" like 'https://%' and length("found_jobs"."url") <= 2000),
	CONSTRAINT "found_jobs_description_length" CHECK (length(trim("found_jobs"."description")) > 0 and length("found_jobs"."description") <= 20000),
	CONSTRAINT "found_jobs_code_score_range" CHECK ("found_jobs"."code_score" between 0 and 100),
	CONSTRAINT "found_jobs_fit_range" CHECK ("found_jobs"."fit" between 1 and 8),
	CONSTRAINT "found_jobs_match_level_range" CHECK ("found_jobs"."match_level" between 0 and 100),
	CONSTRAINT "found_jobs_matches_array" CHECK (jsonb_typeof("found_jobs"."matches") = 'array'),
	CONSTRAINT "found_jobs_gaps_array" CHECK (jsonb_typeof("found_jobs"."gaps") = 'array' and jsonb_array_length("found_jobs"."gaps") <= 4),
	CONSTRAINT "found_jobs_reason_length" CHECK (length("found_jobs"."reason") <= 300)
);
--> statement-breakpoint
ALTER TABLE "found_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_postings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"board" text,
	"external_id" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"title" text NOT NULL,
	"company" text NOT NULL,
	"location" text,
	"remote" boolean NOT NULL,
	"role_kind" text,
	"posted_at" timestamp with time zone NOT NULL,
	"url" text NOT NULL,
	"description" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_postings_source_external_id_key" UNIQUE("source","external_id"),
	CONSTRAINT "job_postings_source_valid" CHECK ("job_postings"."source" in ('greenhouse', 'lever', 'remoteok', 'arbeitnow')),
	CONSTRAINT "job_postings_title_length" CHECK (length(trim("job_postings"."title")) > 0 and length("job_postings"."title") <= 300),
	CONSTRAINT "job_postings_company_length" CHECK (length(trim("job_postings"."company")) > 0 and length("job_postings"."company") <= 200),
	CONSTRAINT "job_postings_location_length" CHECK (length("job_postings"."location") <= 200),
	CONSTRAINT "job_postings_role_kind_valid" CHECK ("job_postings"."role_kind" in ('internship', 'part_time', 'full_time', 'contract')),
	CONSTRAINT "job_postings_url_https" CHECK ("job_postings"."url" like 'https://%' and length("job_postings"."url") <= 2000),
	CONSTRAINT "job_postings_description_length" CHECK (length(trim("job_postings"."description")) > 0 and length("job_postings"."description") <= 20000)
);
--> statement-breakpoint
ALTER TABLE "job_postings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_preferences" (
	"user_id" uuid PRIMARY KEY DEFAULT auth.uid() NOT NULL,
	"location" text,
	"include_remote" boolean DEFAULT true NOT NULL,
	"remote_only" boolean DEFAULT false NOT NULL,
	"role_kinds" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_preferences_location_valid" CHECK ("job_preferences"."location" = trim("job_preferences"."location") and length("job_preferences"."location") between 2 and 100),
	CONSTRAINT "job_preferences_role_kinds_valid" CHECK ("job_preferences"."role_kinds" <@ array['internship', 'part_time', 'full_time', 'contract']::text[])
);
--> statement-breakpoint
ALTER TABLE "job_preferences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_searches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"status" text NOT NULL,
	"counts_toward_limit" boolean NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"terms" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_status" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"candidates_found" integer DEFAULT 0 NOT NULL,
	"reviewed" integer DEFAULT 0 NOT NULL,
	"kept" integer DEFAULT 0 NOT NULL,
	"rejected" integer DEFAULT 0 NOT NULL,
	"rounds" integer DEFAULT 0 NOT NULL,
	"ai_review" text DEFAULT 'complete' NOT NULL,
	"model" text,
	CONSTRAINT "job_searches_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "job_searches_status_valid" CHECK ("job_searches"."status" in ('running', 'success', 'partial', 'no_results', 'failed', 'daily_limit')),
	CONSTRAINT "job_searches_ai_review_valid" CHECK ("job_searches"."ai_review" in ('complete', 'partial', 'unavailable')),
	CONSTRAINT "job_searches_counts_valid" CHECK ("job_searches"."candidates_found" >= 0 and "job_searches"."reviewed" >= 0 and "job_searches"."kept" >= 0 and "job_searches"."rejected" >= 0 and "job_searches"."rounds" >= 0)
);
--> statement-breakpoint
ALTER TABLE "job_searches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_source_state" (
	"source" text NOT NULL,
	"board" text DEFAULT '' NOT NULL,
	"last_success_at" timestamp with time zone,
	"last_attempt_at" timestamp with time zone,
	"last_status" text,
	"robots_host" text NOT NULL,
	"robots_body" text,
	"robots_status" text,
	"robots_fetched_at" timestamp with time zone,
	CONSTRAINT "job_source_state_pkey" PRIMARY KEY("source","board"),
	CONSTRAINT "job_source_state_source_valid" CHECK ("job_source_state"."source" in ('greenhouse', 'lever', 'remoteok', 'arbeitnow')),
	CONSTRAINT "job_source_state_robots_size" CHECK (octet_length("job_source_state"."robots_body") <= 512000),
	CONSTRAINT "job_source_state_robots_status_valid" CHECK ("job_source_state"."robots_status" in ('ok', 'unavailable', 'unreachable'))
);
--> statement-breakpoint
ALTER TABLE "job_source_state" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD COLUMN "source_job_title" text;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD COLUMN "source_job_company" text;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD COLUMN "source_job_url" text;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD COLUMN "source_name" text;--> statement-breakpoint
ALTER TABLE "found_jobs" ADD CONSTRAINT "found_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "found_jobs" ADD CONSTRAINT "found_jobs_search_fk" FOREIGN KEY ("search_id","user_id") REFERENCES "public"."job_searches"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_preferences" ADD CONSTRAINT "job_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_searches" ADD CONSTRAINT "job_searches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "found_jobs_user_search_rank_idx" ON "found_jobs" USING btree ("user_id","search_id","rank");--> statement-breakpoint
CREATE INDEX "job_postings_posted_idx" ON "job_postings" USING btree ("posted_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "job_searches_user_started_idx" ON "job_searches" USING btree ("user_id","started_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_source_job_all_or_none" CHECK (num_nulls("tailored_resumes"."source_job_title", "tailored_resumes"."source_job_company", "tailored_resumes"."source_job_url", "tailored_resumes"."source_name") in (0, 4));--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_source_job_title_length" CHECK (length("tailored_resumes"."source_job_title") <= 300);--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_source_job_company_length" CHECK (length("tailored_resumes"."source_job_company") <= 200);--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_source_job_url_https" CHECK ("tailored_resumes"."source_job_url" like 'https://%' and length("tailored_resumes"."source_job_url") <= 2000);--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_source_name_valid" CHECK ("tailored_resumes"."source_name" in ('greenhouse', 'lever', 'remoteok', 'arbeitnow'));--> statement-breakpoint
CREATE POLICY "found_jobs_select_own" ON "found_jobs" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("found_jobs"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "job_preferences_select_own" ON "job_preferences" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("job_preferences"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "job_preferences_insert_own" ON "job_preferences" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("job_preferences"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "job_preferences_update_own" ON "job_preferences" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("job_preferences"."user_id" = (select auth.uid())) WITH CHECK ("job_preferences"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "job_preferences_delete_own" ON "job_preferences" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("job_preferences"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "job_searches_select_own" ON "job_searches" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("job_searches"."user_id" = (select auth.uid()));