import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { getDraft } from "@/db/queries/drafts";
import { getProfile, type Profile } from "@/db/queries/profile";
import { SETUP_STEPS } from "@/db/schema";
import { type ContactValues, ContactForm } from "@/components/profile/ContactForm";
import { buttonClasses } from "@/components/ui/Button";
import { type StepItem, Stepper } from "@/components/ui/Stepper";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import type { DraftValues } from "@/lib/profile/schemas";
import { formatPhone } from "@/lib/profile/phone";

export const metadata: Metadata = { title: "Set up your profile · Mahoraga" };

type Step = (typeof SETUP_STEPS)[number];

const stepLabels: Record<Step, string> = {
  contact: "Contact",
  experience: "Experience",
  education: "Education",
  projects: "Projects",
  skills: "Skills",
  transcript: "Transcript",
};

function isStep(value: string): value is Step {
  return (SETUP_STEPS as readonly string[]).includes(value);
}

function savedContact(profile: Profile | null, signInEmail: string): ContactValues {
  return {
    fullName: profile?.fullName ?? "",
    preferredName: profile?.preferredName ?? "",
    // FR-003: pre-filled with the sign-in email until contact details are saved.
    contactEmail: profile?.contactEmail ?? signInEmail,
    phone: profile?.phone ? formatPhone(profile.phone) : "",
    linkedinUrl: profile?.linkedinUrl ?? "",
    githubUrl: profile?.githubUrl ?? "",
    websiteUrl: profile?.websiteUrl ?? "",
  };
}

/** A draft's text values laid over the saved ones (drafts may hold any subset). */
function withDraft(saved: ContactValues, draft: DraftValues | null): ContactValues {
  if (!draft) return saved;
  const merged = { ...saved };
  for (const key of Object.keys(saved) as (keyof ContactValues)[]) {
    const value = draft[key];
    if (typeof value === "string") merged[key] = value;
  }
  return merged;
}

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

async function SetupStep({ params }: StepPageProps) {
  const { step } = await params;
  if (!isStep(step)) notFound();

  const { user, accessToken } = await getUserSession();
  const { profile, contactDraft } = await withRls(accessToken, async (tx) => ({
    profile: await getProfile(tx),
    contactDraft: step === "contact" ? await getDraft(tx, "contact") : null,
  }));

  const reachedStep = profile?.setupStep ?? "contact";
  const reached = isStep(reachedStep) ? SETUP_STEPS.indexOf(reachedStep) : 0;
  const steps: StepItem[] = SETUP_STEPS.map((key, index) => ({
    key,
    label: stepLabels[key],
    state: key === step ? "current" : index <= reached ? "done" : "upcoming",
    href: index <= reached ? `/setup/${key}` : undefined,
  }));

  const saved = savedContact(profile, user.email);
  const next = SETUP_STEPS[SETUP_STEPS.indexOf(step) + 1];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-h1">Set up your profile</h1>
      <Stepper steps={steps} />
      <section aria-labelledby="step-heading" className="flex flex-col gap-5">
        <h2 id="step-heading" className="m-0 text-h2">
          {stepLabels[step]}
        </h2>
        {step === "contact" ? (
          <ContactForm initial={withDraft(saved, contactDraft)} saved={saved} inSetup />
        ) : (
          <>
            <p className="m-0 text-body text-fg-2">This step is being built next.</p>
            {next ? (
              <Link href={`/setup/${next}`} className={buttonClasses("secondary", "md")}>
                Next
              </Link>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
