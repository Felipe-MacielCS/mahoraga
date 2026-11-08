import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
import { withRls } from "@/db/client";
import { getDraft } from "@/db/queries/drafts";
import { listEducation, listExperience, listProjects } from "@/db/queries/entries";
import { getProfile } from "@/db/queries/profile";
import { listSkills } from "@/db/queries/skills";
import { countBySchool, listCourses } from "@/db/queries/transcript";
import { ContactSection } from "@/components/profile/ContactSection";
import { savedContact, withDraft } from "@/components/profile/contact-values";
import {
  EducationSection,
  ExperienceSection,
  ProjectsSection,
  SkillsSection,
  TranscriptSection,
} from "@/components/profile/sections";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Profile · Mahoraga" };

// The whole profile, one section per area in setup order (contracts/routes.md,
// US2-5, FR-013, FR-014). Entries are edited on their own pages
// (/profile/<kind>/<id>); skills are edited in place.

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-h1">Profile</h1>
      {/* Reads the session, so it streams in its own boundary (as /setup/[step] does). */}
      <Suspense
        fallback={
          <div className="flex justify-center py-8">
            <WheelLoader size={40} label="Loading" />
          </div>
        }
      >
        <ProfileSections />
      </Suspense>
    </div>
  );
}

async function ProfileSections() {
  const { user, accessToken } = await getUserSession();
  const data = await withRls(accessToken, async (tx) => ({
    profile: await getProfile(tx),
    contactDraft: await getDraft(tx, "contact"),
    experience: await listExperience(tx),
    education: await listEducation(tx),
    projects: await listProjects(tx),
    skills: await listSkills(tx),
    courses: await listCourses(tx),
  }));
  const { profile, contactDraft } = data;
  const saved = savedContact(profile, user.email);

  return (
    <div className="flex flex-col gap-7">
      <Section id="contact" title="Contact">
        <ContactSection
          saved={saved}
          initial={withDraft(saved, contactDraft)}
          hasProfile={profile !== null}
          hasDraft={contactDraft !== null}
        />
      </Section>
      <Section id="experience" title="Experience">
        <ExperienceSection mode="profile" entries={data.experience} draft={null} />
      </Section>
      <Section id="education" title="Education">
        <EducationSection mode="profile" entries={data.education} draft={null} courseCounts={countBySchool(data.courses)} />
      </Section>
      <Section id="projects" title="Projects">
        <ProjectsSection mode="profile" entries={data.projects} draft={null} skillNames={[]} />
      </Section>
      <Section id="skills" title="Skills">
        <SkillsSection skills={data.skills} />
      </Section>
      <Section id="transcript" title="Transcript">
        <TranscriptSection mode="profile" schools={data.education} courses={data.courses} draft={null} />
      </Section>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const headingId = `section-${id}`;
  return (
    <section id={id} aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="m-0 text-h2">
        {title}
      </h2>
      {children}
    </section>
  );
}
