CREATE TABLE "generation_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_ms" integer,
	"outcome" text NOT NULL,
	"counts_toward_limit" boolean NOT NULL,
	"rejected_count" integer DEFAULT 0 NOT NULL,
	"reason_counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"retried" boolean DEFAULT false NOT NULL,
	"prompt_version" text NOT NULL,
	"model" text NOT NULL,
	CONSTRAINT "generation_events_outcome_valid" CHECK ("generation_events"."outcome" in ('started', 'success', 'rejected', 'invalid_output', 'unavailable', 'timeout', 'quota', 'daily_limit')),
	CONSTRAINT "generation_events_rejected_count_valid" CHECK ("generation_events"."rejected_count" >= 0),
	CONSTRAINT "generation_events_reason_counts_object" CHECK (jsonb_typeof("generation_events"."reason_counts") = 'object')
);
--> statement-breakpoint
ALTER TABLE "generation_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tailored_resumes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"status" text NOT NULL,
	"company" text,
	"job_title" text,
	"suggested_company" text,
	"suggested_job_title" text,
	"job_description" text NOT NULL,
	"content" jsonb NOT NULL,
	"report" jsonb NOT NULL,
	"fingerprints" jsonb NOT NULL,
	"regenerates_id" uuid,
	"prompt_version" text NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"saved_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tailored_resumes_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "tailored_resumes_status_valid" CHECK ("tailored_resumes"."status" in ('unsaved', 'saved')),
	CONSTRAINT "tailored_resumes_saved_named" CHECK ("tailored_resumes"."status" = 'unsaved' or ("tailored_resumes"."company" is not null and "tailored_resumes"."job_title" is not null)),
	CONSTRAINT "tailored_resumes_company_length" CHECK (length(trim("tailored_resumes"."company")) > 0 and length("tailored_resumes"."company") <= 200),
	CONSTRAINT "tailored_resumes_job_title_length" CHECK (length(trim("tailored_resumes"."job_title")) > 0 and length("tailored_resumes"."job_title") <= 200),
	CONSTRAINT "tailored_resumes_suggested_company_length" CHECK (length("tailored_resumes"."suggested_company") <= 200),
	CONSTRAINT "tailored_resumes_suggested_job_title_length" CHECK (length("tailored_resumes"."suggested_job_title") <= 200),
	CONSTRAINT "tailored_resumes_job_description_length" CHECK (length(trim("tailored_resumes"."job_description")) >= 200 and length("tailored_resumes"."job_description") <= 15000),
	CONSTRAINT "tailored_resumes_content_size" CHECK (pg_column_size("tailored_resumes"."content") <= 65536),
	CONSTRAINT "tailored_resumes_report_size" CHECK (pg_column_size("tailored_resumes"."report") <= 32768)
);
--> statement-breakpoint
ALTER TABLE "tailored_resumes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "profile_drafts" DROP CONSTRAINT "profile_drafts_form_key_valid";--> statement-breakpoint
ALTER TABLE "profile_drafts" DROP CONSTRAINT "profile_drafts_data_size";--> statement-breakpoint
ALTER TABLE "generation_events" ADD CONSTRAINT "generation_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_regenerates_fk" FOREIGN KEY ("regenerates_id","user_id") REFERENCES "public"."tailored_resumes"("id","user_id") ON DELETE set null ("regenerates_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generation_events_user_started_idx" ON "generation_events" USING btree ("user_id","started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "tailored_resumes_one_unsaved" ON "tailored_resumes" USING btree ("user_id") WHERE status = 'unsaved';--> statement-breakpoint
CREATE INDEX "tailored_resumes_user_created_idx" ON "tailored_resumes" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "profile_drafts" ADD CONSTRAINT "profile_drafts_form_key_valid" CHECK ("profile_drafts"."form_key" ~ '^(contact|tailor|(experience|education|project|course):(new|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))$');--> statement-breakpoint
ALTER TABLE "profile_drafts" ADD CONSTRAINT "profile_drafts_data_size" CHECK (pg_column_size("profile_drafts"."data") <= case when "profile_drafts"."form_key" = 'tailor' then 65536 else 32768 end);--> statement-breakpoint
CREATE POLICY "generation_events_select_own" ON "generation_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("generation_events"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "tailored_resumes_select_own" ON "tailored_resumes" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("tailored_resumes"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "tailored_resumes_delete_own" ON "tailored_resumes" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("tailored_resumes"."user_id" = (select auth.uid()));