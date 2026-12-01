import { readFileSync } from "node:fs";
import path from "node:path";
import { adminClient } from "./supabase.ts";

// Inserts a fake profile fixture (tests/fixtures/tailoring/profiles) for a
// test user through the service role, and marks setup complete. Used by the
// resume integration and e2e suites. All content is invented (Constitution V).

export type ProfileFixture = {
  contact: Record<string, string | null>;
  experience: { title: string; organization: string; roleType: string | null; startMonth: string; endMonth: string | null; isCurrent: boolean; accomplishments: string[] }[];
  projects: { name: string; role: string | null; startMonth: string | null; endMonth: string | null; url: string | null; accomplishments: string[]; skills: string[] }[];
  education: {
    school: string;
    credential: string;
    fieldOfStudy: string | null;
    startMonth: string | null;
    endMonth: string | null;
    gpa: number | null;
    gpaScale: number | null;
    honors: string | null;
    courses: { code: string | null; title: string; term: string; grade: string | null; credits: number | null }[];
  }[];
  skills: { name: string; category: string | null }[];
};

const skillKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

async function insert<T>(table: string, rows: Record<string, unknown> | Record<string, unknown>[]): Promise<T[]> {
  const { data, error } = await adminClient().from(table).insert(rows).select("id");
  if (error) throw new Error(`seed ${table}: ${error.message}`);
  return (data ?? []) as T[];
}

export async function seedProfile(userId: string, name: "student" | "experienced" | "full"): Promise<void> {
  const fixture: ProfileFixture = JSON.parse(readFileSync(path.join("tests", "fixtures", "tailoring", "profiles", `${name}.json`), "utf8"));
  await seedProfileData(userId, fixture);
}

/** Inserts the given profile for a user and marks setup complete. */
export async function seedProfileData(userId: string, fixture: ProfileFixture): Promise<void> {
  const admin = adminClient();
  const c = fixture.contact;

  const { error: profileError } = await admin.from("profiles").insert({
    user_id: userId,
    full_name: c.fullName,
    preferred_name: c.preferredName,
    contact_email: c.contactEmail,
    phone: c.phone,
    linkedin_url: c.linkedinUrl,
    github_url: c.githubUrl,
    website_url: c.websiteUrl,
    setup_step: "transcript",
  });
  if (profileError) throw new Error(`seed profiles: ${profileError.message}`);

  const skillIds = new Map<string, string>();
  for (const [position, skill] of fixture.skills.entries()) {
    const [row] = await insert<{ id: string }>("skills", {
      user_id: userId,
      name: skill.name,
      name_key: skillKey(skill.name),
      category: skill.category,
      position,
    });
    skillIds.set(skill.name, row.id);
  }

  for (const entry of fixture.experience) {
    const [row] = await insert<{ id: string }>("experience_entries", {
      user_id: userId,
      title: entry.title,
      organization: entry.organization,
      role_type: entry.roleType,
      start_month: entry.startMonth,
      end_month: entry.endMonth,
      is_current: entry.isCurrent,
    });
    if (entry.accomplishments.length > 0) {
      await insert("accomplishments", entry.accomplishments.map((text, position) => ({ user_id: userId, experience_id: row.id, text, position })));
    }
  }

  for (const [position, entry] of fixture.projects.entries()) {
    const [row] = await insert<{ id: string }>("project_entries", {
      user_id: userId,
      name: entry.name,
      role: entry.role,
      start_month: entry.startMonth,
      end_month: entry.endMonth,
      url: entry.url,
      position,
    });
    if (entry.accomplishments.length > 0) {
      await insert("accomplishments", entry.accomplishments.map((text, i) => ({ user_id: userId, project_id: row.id, text, position: i })));
    }
    const links = entry.skills.map((skill) => ({ user_id: userId, project_id: row.id, skill_id: skillIds.get(skill) }));
    if (links.length > 0) {
      const { error } = await admin.from("project_skills").insert(links);
      if (error) throw new Error(`seed project_skills: ${error.message}`);
    }
  }

  for (const entry of fixture.education) {
    const [row] = await insert<{ id: string }>("education_entries", {
      user_id: userId,
      school: entry.school,
      credential: entry.credential,
      field_of_study: entry.fieldOfStudy,
      start_month: entry.startMonth,
      end_month: entry.endMonth,
      gpa: entry.gpa,
      gpa_scale: entry.gpaScale,
      honors: entry.honors,
    });
    if (entry.courses.length > 0) {
      await insert(
        "transcript_courses",
        entry.courses.map((course) => ({ user_id: userId, education_id: row.id, ...course })),
      );
    }
  }

  const { error } = await admin.from("users").update({ profile_setup_complete: true }).eq("id", userId);
  if (error) throw new Error(`seed users: ${error.message}`);
}

/** A fake job description, with an optional line choosing the fake AI's scripted answer. */
export function jobText(name: string, scenario?: string): string {
  const text = readFileSync(path.join("tests", "fixtures", "tailoring", "jobs", `${name}.txt`), "utf8");
  return scenario ? `${text.trimEnd()}\n\nFAKE_SCENARIO: ${scenario}\n` : text;
}
