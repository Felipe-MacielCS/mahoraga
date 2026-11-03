import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { type Tx, withRls } from "@/db/client";
import { getDraft } from "@/db/queries/drafts";
import { listEducation, listExperience, listProjects } from "@/db/queries/entries";
import { getProfile } from "@/db/queries/profile";
import { listSkills } from "@/db/queries/skills";
import { countBySchool, listCourses } from "@/db/queries/transcript";
import { ContactForm } from "@/components/profile/ContactForm";
import { savedContact, withDraft } from "@/components/profile/contact-values";
import {
  EducationSection,
  ExperienceSection,
  ProjectsSection,
  SkillsSection,
  TranscriptSection,
} from "@/components/profile/sections";
import { StepFooter } from "@/components/profile/StepFooter";
import { type StepItem, Stepper } from "@/components/ui/Stepper";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import { canVisit, isStep, nextStep, previousStep, type StepName, STEPS, stepLabel } from "@/lib/profile/setup-steps";

export const metadata: Metadata = { title: "Set up your profile · Mahoraga" };

type StepPageProps = { params: Promise<{ step: string }> };

// The session and profile reads sit inside this page's own Suspense boundary,
// so navigating between steps stays instant (Next 16 Cache Components; see
// node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md).
export default function SetupStepPage({ params }: StepPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-8">
          <WheelLoader size={40} label="Loading" />
        </div>
      }
    >
      <SetupStep params={params} />
    </Suspense>
  );
}

/** What one step shows: its saved entries and the new-entry form's draft. */
async function loadStep(tx: Tx, step: StepName) {
  switch (step) {
    case "contact":
      return { step, draft: await getDraft(tx, "contact") } as const;
    case "experience":
      return { step, entries: await listExperience(tx), draft: await getDraft(tx, "experience:new") } as const;
    case "education": {
      const courses = await listCourses(tx);
      return { step, entries: await listEducation(tx), draft: await getDraft(tx, "education:new"), courseCounts: countBySchool(courses) } as const;
    }
    case "projects":
      return {
        step,
        entries: await listProjects(tx),
        draft: await getDraft(tx, "project:new"),
        skillNames: (await listSkills(tx)).map((s) => s.name),
      } as const;
    case "skills":
      return { step, skills: await listSkills(tx) } as const;
    case "transcript":
      return { step, schools: await listEducation(tx), courses: await listCourses(tx), draft: await getDraft(tx, "course:new") } as const;
  }
}

async function SetupStep({ params }: StepPageProps) {
  const { step } = await params;
  if (!isStep(step)) notFound();

  const { user, accessToken } = await getUserSession();
  const { profile, content } = await withRls(accessToken, async (tx) => ({
    profile: await getProfile(tx),
    content: await loadStep(tx, step),
  }));

  // Later steps open only once reached (contracts/routes.md).
  const reached = profile?.setupStep ?? "contact";
  if (!canVisit(step, reached)) redirect(`/setup/${isStep(reached) ? reached : "contact"}`);

  const skipped = profile?.skippedSteps ?? [];
  const steps: StepItem[] = STEPS.map((key) => {
    const open = canVisit(key, reached);
    return {
      key,
      label: stepLabel(key),
      state: key === step ? "current" : skipped.includes(key) ? "skipped" : open ? "done" : "upcoming",
      href: open ? `/setup/${key}` : undefined,
    };
  });

  const saved = savedContact(profile, user.email);
  const back = previousStep(step);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-h1">Set up your profile</h1>
      <Stepper steps={steps} />
      <section aria-labelledby="step-heading" className="flex flex-col gap-5">
        <h2 id="step-heading" className="m-0 text-h2">
          {stepLabel(step)}
        </h2>
        {content.step === "contact" ? (
          // Contact can't be skipped; its own "Next" saves and continues.
          <ContactForm initial={withDraft(saved, content.draft)} saved={saved} inSetup />
        ) : (
          <>
            {content.step === "experience" ? <ExperienceSection mode="setup" entries={content.entries} draft={content.draft} /> : null}
            {content.step === "education" ? (
              <EducationSection mode="setup" entries={content.entries} draft={content.draft} courseCounts={content.courseCounts} />
            ) : null}
            {content.step === "projects" ? (
              <ProjectsSection mode="setup" entries={content.entries} draft={content.draft} skillNames={content.skillNames} />
            ) : null}
            {content.step === "skills" ? <SkillsSection skills={content.skills} /> : null}
            {content.step === "transcript" ? (
              <TranscriptSection mode="setup" schools={content.schools} courses={content.courses} draft={content.draft} />
            ) : null}
            <StepFooter step={step} backHref={back ? `/setup/${back}` : null} canSkip isLast={nextStep(step) === null} />
          </>
        )}
      </section>
    </div>
  );
}
