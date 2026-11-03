import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { getDraft } from "@/db/queries/drafts";
import { getProfile } from "@/db/queries/profile";
import { ContactForm } from "@/components/profile/ContactForm";
import { savedContact, withDraft } from "@/components/profile/contact-values";
import { StepFooter } from "@/components/profile/StepFooter";
import { type StepItem, Stepper } from "@/components/ui/Stepper";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import { canVisit, isStep, nextStep, previousStep, STEPS, stepLabel } from "@/lib/profile/setup-steps";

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

async function SetupStep({ params }: StepPageProps) {
  const { step } = await params;
  if (!isStep(step)) notFound();

  const { user, accessToken } = await getUserSession();
  const { profile, contactDraft } = await withRls(accessToken, async (tx) => ({
    profile: await getProfile(tx),
    contactDraft: step === "contact" ? await getDraft(tx, "contact") : null,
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
        {step === "contact" ? (
          // Contact can't be skipped; its own "Next" saves and continues.
          <ContactForm initial={withDraft(saved, contactDraft)} saved={saved} inSetup />
        ) : (
          <>
            {/* Each section's list and form arrive with its user story (US3 to US7). */}
            <p className="m-0 text-body text-fg-2">Nothing added yet.</p>
            <StepFooter
              step={step}
              backHref={back ? `/setup/${back}` : null}
              canSkip
              isLast={nextStep(step) === null}
            />
          </>
        )}
      </section>
    </div>
  );
}
