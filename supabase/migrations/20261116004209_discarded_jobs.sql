CREATE TABLE "discarded_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"title" text NOT NULL,
	"company" text NOT NULL,
	"location" text,
	"remote" boolean NOT NULL,
	"posted_at" timestamp with time zone NOT NULL,
	"url" text NOT NULL,
	"discarded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discarded_jobs_user_posting_key" UNIQUE("user_id","source","external_id"),
	CONSTRAINT "discarded_jobs_source_valid" CHECK ("discarded_jobs"."source" in ('greenhouse', 'lever', 'remoteok', 'arbeitnow')),
	CONSTRAINT "discarded_jobs_external_id_length" CHECK (length(trim("discarded_jobs"."external_id")) > 0 and length("discarded_jobs"."external_id") <= 200),
	CONSTRAINT "discarded_jobs_dedupe_key_length" CHECK (length(trim("discarded_jobs"."dedupe_key")) > 0 and length("discarded_jobs"."dedupe_key") <= 600),
	CONSTRAINT "discarded_jobs_title_length" CHECK (length(trim("discarded_jobs"."title")) > 0 and length("discarded_jobs"."title") <= 300),
	CONSTRAINT "discarded_jobs_company_length" CHECK (length(trim("discarded_jobs"."company")) > 0 and length("discarded_jobs"."company") <= 200),
	CONSTRAINT "discarded_jobs_location_length" CHECK (length("discarded_jobs"."location") <= 200),
	CONSTRAINT "discarded_jobs_url_https" CHECK ("discarded_jobs"."url" like 'https://%' and length("discarded_jobs"."url") <= 2000)
);
--> statement-breakpoint
ALTER TABLE "discarded_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "discarded_jobs" ADD CONSTRAINT "discarded_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "discarded_jobs_select_own" ON "discarded_jobs" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("discarded_jobs"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "discarded_jobs_insert_own" ON "discarded_jobs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("discarded_jobs"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "discarded_jobs_delete_own" ON "discarded_jobs" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("discarded_jobs"."user_id" = (select auth.uid()));