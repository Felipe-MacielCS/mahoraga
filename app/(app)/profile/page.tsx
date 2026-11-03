import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { withRls } from "@/db/client";
import { getDraft } from "@/db/queries/drafts";
import { getProfile } from "@/db/queries/profile";
import { ContactSection } from "@/components/profile/ContactSection";
import { savedContact, withDraft } from "@/components/profile/contact-values";
import { buttonClasses } from "@/components/ui/Button";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Profile · Mahoraga" };

// The whole profile, one section per area in setup order (contracts/routes.md,
// US2-5, FR-013, FR-014). Sections other than Contact fill in with their user
// stories (US3 to US7).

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
  const { profile, contactDraft } = await withRls(accessToken, async (tx) => ({
    profile: await getProfile(tx),
    contactDraft: await getDraft(tx, "contact"),
  }));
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
        <Empty addHref="/profile/experience/new" addLabel="Add experience" />
      </Section>
      <Section id="education" title="Education">
        <Empty addHref="/profile/education/new" addLabel="Add education" />
      </Section>
      <Section id="projects" title="Projects">
        <Empty addHref="/profile/project/new" addLabel="Add a project" />
      </Section>
      <Section id="skills" title="Skills">
        {/* Skills are added with a field in this section (US6). */}
        <Empty />
      </Section>
      <Section id="transcript" title="Transcript">
        <Empty addHref="/profile/course/new" addLabel="Add a course" />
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

function Empty({ addHref, addLabel }: { addHref?: string; addLabel?: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-body text-fg-2">Nothing added yet</p>
      {addHref ? (
        <div>
          <Link href={addHref} className={buttonClasses("secondary", "sm")}>
            {addLabel}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
