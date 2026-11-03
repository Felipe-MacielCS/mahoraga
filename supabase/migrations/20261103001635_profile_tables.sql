CREATE TABLE "accomplishments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"experience_id" uuid,
	"project_id" uuid,
	"text" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accomplishments_one_parent" CHECK (num_nonnulls("accomplishments"."experience_id", "accomplishments"."project_id") = 1),
	CONSTRAINT "accomplishments_text_length" CHECK (length(trim("accomplishments"."text")) > 0 and length("accomplishments"."text") <= 500)
);
--> statement-breakpoint
ALTER TABLE "accomplishments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "education_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"school" text NOT NULL,
	"credential" text NOT NULL,
	"field_of_study" text,
	"start_month" date,
	"end_month" date,
	"gpa" numeric(4, 2),
	"gpa_scale" numeric(3, 1),
	"honors" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "education_entries_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "education_entries_school_length" CHECK (length(trim("education_entries"."school")) > 0 and length("education_entries"."school") <= 200),
	CONSTRAINT "education_entries_credential_length" CHECK (length(trim("education_entries"."credential")) > 0 and length("education_entries"."credential") <= 200),
	CONSTRAINT "education_entries_field_of_study_length" CHECK (length("education_entries"."field_of_study") <= 200),
	CONSTRAINT "education_entries_honors_length" CHECK (length("education_entries"."honors") <= 200),
	CONSTRAINT "education_entries_start_month_first" CHECK (extract(day from "education_entries"."start_month") = 1),
	CONSTRAINT "education_entries_end_month_first" CHECK (extract(day from "education_entries"."end_month") = 1),
	CONSTRAINT "education_entries_end_after_start" CHECK ("education_entries"."end_month" >= "education_entries"."start_month"),
	CONSTRAINT "education_entries_gpa_scale_valid" CHECK ("education_entries"."gpa_scale" in (4.0, 4.3, 5.0, 10.0)),
	CONSTRAINT "education_entries_gpa_range" CHECK ("education_entries"."gpa" >= 0 and "education_entries"."gpa" <= "education_entries"."gpa_scale"),
	CONSTRAINT "education_entries_gpa_with_scale" CHECK (("education_entries"."gpa" is null) = ("education_entries"."gpa_scale" is null))
);
--> statement-breakpoint
ALTER TABLE "education_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "experience_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"title" text NOT NULL,
	"organization" text NOT NULL,
	"role_type" text,
	"start_month" date NOT NULL,
	"end_month" date,
	"is_current" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "experience_entries_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "experience_entries_title_length" CHECK (length(trim("experience_entries"."title")) > 0 and length("experience_entries"."title") <= 200),
	CONSTRAINT "experience_entries_organization_length" CHECK (length(trim("experience_entries"."organization")) > 0 and length("experience_entries"."organization") <= 200),
	CONSTRAINT "experience_entries_role_type_length" CHECK (length("experience_entries"."role_type") <= 50),
	CONSTRAINT "experience_entries_start_month_first" CHECK (extract(day from "experience_entries"."start_month") = 1),
	CONSTRAINT "experience_entries_end_month_first" CHECK (extract(day from "experience_entries"."end_month") = 1),
	CONSTRAINT "experience_entries_end_after_start" CHECK ("experience_entries"."end_month" >= "experience_entries"."start_month"),
	CONSTRAINT "experience_entries_current_xor_end" CHECK ("experience_entries"."is_current" = ("experience_entries"."end_month" is null))
);
--> statement-breakpoint
ALTER TABLE "experience_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profile_drafts" (
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"form_key" text NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_drafts_pkey" PRIMARY KEY("user_id","form_key"),
	CONSTRAINT "profile_drafts_form_key_valid" CHECK ("profile_drafts"."form_key" ~ '^(contact|(experience|education|project|course):(new|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))$'),
	CONSTRAINT "profile_drafts_data_size" CHECK (pg_column_size("profile_drafts"."data") <= 32768)
);
--> statement-breakpoint
ALTER TABLE "profile_drafts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY DEFAULT auth.uid() NOT NULL,
	"full_name" text NOT NULL,
	"preferred_name" text,
	"contact_email" text NOT NULL,
	"phone" text,
	"linkedin_url" text,
	"github_url" text,
	"website_url" text,
	"setup_step" text DEFAULT 'contact' NOT NULL,
	"skipped_steps" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_full_name_length" CHECK (length(trim("profiles"."full_name")) > 0 and length("profiles"."full_name") <= 200),
	CONSTRAINT "profiles_preferred_name_length" CHECK (length("profiles"."preferred_name") <= 200),
	CONSTRAINT "profiles_contact_email_length" CHECK (length(trim("profiles"."contact_email")) > 0 and length("profiles"."contact_email") <= 254),
	CONSTRAINT "profiles_phone_e164" CHECK ("profiles"."phone" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "profiles_linkedin_url_length" CHECK (length("profiles"."linkedin_url") <= 2048),
	CONSTRAINT "profiles_github_url_length" CHECK (length("profiles"."github_url") <= 2048),
	CONSTRAINT "profiles_website_url_length" CHECK (length("profiles"."website_url") <= 2048),
	CONSTRAINT "profiles_setup_step_valid" CHECK ("profiles"."setup_step" in ('contact', 'experience', 'education', 'projects', 'skills', 'transcript')),
	CONSTRAINT "profiles_skipped_steps_valid" CHECK ("profiles"."skipped_steps" <@ array['experience', 'education', 'projects', 'skills', 'transcript']::text[])
);
--> statement-breakpoint
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "project_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"name" text NOT NULL,
	"role" text,
	"start_month" date,
	"end_month" date,
	"url" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_entries_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "project_entries_name_length" CHECK (length(trim("project_entries"."name")) > 0 and length("project_entries"."name") <= 200),
	CONSTRAINT "project_entries_role_length" CHECK (length("project_entries"."role") <= 200),
	CONSTRAINT "project_entries_url_length" CHECK (length("project_entries"."url") <= 2048),
	CONSTRAINT "project_entries_start_month_first" CHECK (extract(day from "project_entries"."start_month") = 1),
	CONSTRAINT "project_entries_end_month_first" CHECK (extract(day from "project_entries"."end_month") = 1),
	CONSTRAINT "project_entries_end_after_start" CHECK ("project_entries"."end_month" >= "project_entries"."start_month")
);
--> statement-breakpoint
ALTER TABLE "project_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "project_skills" (
	"project_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	CONSTRAINT "project_skills_pkey" PRIMARY KEY("project_id","skill_id")
);
--> statement-breakpoint
ALTER TABLE "project_skills" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"category" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skills_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "skills_user_id_name_key_key" UNIQUE("user_id","name_key"),
	CONSTRAINT "skills_name_length" CHECK (length(trim("skills"."name")) > 0 and length("skills"."name") <= 100),
	CONSTRAINT "skills_name_key_length" CHECK (length(trim("skills"."name_key")) > 0 and length("skills"."name_key") <= 100),
	CONSTRAINT "skills_category_length" CHECK (length("skills"."category") <= 50)
);
--> statement-breakpoint
ALTER TABLE "skills" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "transcript_courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"education_id" uuid NOT NULL,
	"code" text,
	"title" text NOT NULL,
	"term" text NOT NULL,
	"grade" text,
	"credits" numeric(4, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transcript_courses_code_length" CHECK (length("transcript_courses"."code") <= 20),
	CONSTRAINT "transcript_courses_title_length" CHECK (length(trim("transcript_courses"."title")) > 0 and length("transcript_courses"."title") <= 200),
	CONSTRAINT "transcript_courses_term_length" CHECK (length(trim("transcript_courses"."term")) > 0 and length("transcript_courses"."term") <= 50),
	CONSTRAINT "transcript_courses_grade_valid" CHECK ("transcript_courses"."grade" in ('A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F', 'Pass', 'Fail', 'Withdrawn')),
	CONSTRAINT "transcript_courses_credits_range" CHECK ("transcript_courses"."credits" >= 0 and "transcript_courses"."credits" <= 99.99)
);
--> statement-breakpoint
ALTER TABLE "transcript_courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "accomplishments" ADD CONSTRAINT "accomplishments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accomplishments" ADD CONSTRAINT "accomplishments_experience_fk" FOREIGN KEY ("experience_id","user_id") REFERENCES "public"."experience_entries"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accomplishments" ADD CONSTRAINT "accomplishments_project_fk" FOREIGN KEY ("project_id","user_id") REFERENCES "public"."project_entries"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education_entries" ADD CONSTRAINT "education_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experience_entries" ADD CONSTRAINT "experience_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_drafts" ADD CONSTRAINT "profile_drafts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_entries" ADD CONSTRAINT "project_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_skills" ADD CONSTRAINT "project_skills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_skills" ADD CONSTRAINT "project_skills_project_fk" FOREIGN KEY ("project_id","user_id") REFERENCES "public"."project_entries"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_skills" ADD CONSTRAINT "project_skills_skill_fk" FOREIGN KEY ("skill_id","user_id") REFERENCES "public"."skills"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript_courses" ADD CONSTRAINT "transcript_courses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript_courses" ADD CONSTRAINT "transcript_courses_education_fk" FOREIGN KEY ("education_id","user_id") REFERENCES "public"."education_entries"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "accomplishments_select_own" ON "accomplishments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("accomplishments"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "accomplishments_insert_own" ON "accomplishments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("accomplishments"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "accomplishments_update_own" ON "accomplishments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("accomplishments"."user_id" = (select auth.uid())) WITH CHECK ("accomplishments"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "accomplishments_delete_own" ON "accomplishments" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("accomplishments"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "education_entries_select_own" ON "education_entries" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("education_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "education_entries_insert_own" ON "education_entries" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("education_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "education_entries_update_own" ON "education_entries" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("education_entries"."user_id" = (select auth.uid())) WITH CHECK ("education_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "education_entries_delete_own" ON "education_entries" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("education_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "experience_entries_select_own" ON "experience_entries" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("experience_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "experience_entries_insert_own" ON "experience_entries" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("experience_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "experience_entries_update_own" ON "experience_entries" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("experience_entries"."user_id" = (select auth.uid())) WITH CHECK ("experience_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "experience_entries_delete_own" ON "experience_entries" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("experience_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_drafts_select_own" ON "profile_drafts" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profile_drafts"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_drafts_insert_own" ON "profile_drafts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("profile_drafts"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_drafts_update_own" ON "profile_drafts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("profile_drafts"."user_id" = (select auth.uid())) WITH CHECK ("profile_drafts"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_drafts_delete_own" ON "profile_drafts" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("profile_drafts"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profiles_select_own" ON "profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profiles"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profiles_insert_own" ON "profiles" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("profiles"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profiles_update_own" ON "profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("profiles"."user_id" = (select auth.uid())) WITH CHECK ("profiles"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profiles_delete_own" ON "profiles" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("profiles"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_entries_select_own" ON "project_entries" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("project_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_entries_insert_own" ON "project_entries" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("project_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_entries_update_own" ON "project_entries" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("project_entries"."user_id" = (select auth.uid())) WITH CHECK ("project_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_entries_delete_own" ON "project_entries" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("project_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_skills_select_own" ON "project_skills" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("project_skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_skills_insert_own" ON "project_skills" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("project_skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_skills_update_own" ON "project_skills" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("project_skills"."user_id" = (select auth.uid())) WITH CHECK ("project_skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "project_skills_delete_own" ON "project_skills" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("project_skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "skills_select_own" ON "skills" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "skills_insert_own" ON "skills" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "skills_update_own" ON "skills" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("skills"."user_id" = (select auth.uid())) WITH CHECK ("skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "skills_delete_own" ON "skills" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("skills"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "transcript_courses_select_own" ON "transcript_courses" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("transcript_courses"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "transcript_courses_insert_own" ON "transcript_courses" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("transcript_courses"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "transcript_courses_update_own" ON "transcript_courses" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("transcript_courses"."user_id" = (select auth.uid())) WITH CHECK ("transcript_courses"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "transcript_courses_delete_own" ON "transcript_courses" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("transcript_courses"."user_id" = (select auth.uid()));