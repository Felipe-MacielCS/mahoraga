import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { getDraft } from "@/db/queries/drafts";
import { generationsLeftToday } from "@/db/queries/generation-events";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { getLatestUnsaved } from "@/db/queries/resumes";
import { JobDescriptionForm } from "@/components/resume/JobDescriptionForm";
import { MatchReport } from "@/components/resume/MatchReport";
import { OutOfDateNotice } from "@/components/resume/OutOfDateNotice";
import { ResumePlaceholder, ResumePreviewArea, ResumeWorkspace } from "@/components/resume/ResumePanel";
import { SaveResumeDialog } from "@/components/resume/SaveResumeDialog";
import { SourceJobNote } from "@/components/resume/SourceJobNote";
import { buttonClasses } from "@/components/ui/Button";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import { TAILOR_DRAFT_KEY } from "@/lib/resume/constants";
import { isOutOfDate } from "@/lib/resume/fingerprint";
import { hasAccomplishments } from "@/lib/resume/profile";

export const metadata: Metadata = { title: "Tailor a resume · Mahoraga" };

// Generating calls the AI once or twice within a 60-second budget (research.md §R9).
export const maxDuration = 60;

// Paste a job description, generate, and see the latest unsaved resume
// (User Story 1, contracts/routes.md).
export default function TailorPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-h1">Tailor a resume</h1>
      <Suspense
        fallback={
          <div className="flex justify-center py-8">
            <WheelLoader size={40} label="Loading" />
          </div>
        }
      >
        <Tailor />
      </Suspense>
    </div>
  );
}

async function Tailor() {
  const { accessToken } = await getUserSession();
  const { profile, latest, draft } = await withRls(accessToken, async (tx) => ({
    profile: await loadProfileForResume(tx),
    latest: await getLatestUnsaved(tx),
    draft: await getDraft(tx, TAILOR_DRAFT_KEY),
  }));
  if (!profile.setupComplete || !profile.contact) redirect("/setup");

  if (!hasAccomplishments(profile)) {
    return (
      <section aria-labelledby="needs-accomplishments" className="flex max-w-form flex-col gap-3 rounded-md bg-surface-1 p-5">
        <h2 id="needs-accomplishments" className="m-0 text-label text-fg-1">
          Your profile needs something to build bullets from
        </h2>
        <p className="m-0 text-small text-fg-2">
          Add at least one experience or project with an accomplishment to your profile first.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/profile/experience/new" className={buttonClasses("secondary", "sm")}>
            Add experience
          </Link>
          <Link href="/profile/project/new" className={buttonClasses("secondary", "sm")}>
            Add a project
          </Link>
        </div>
      </section>
    );
  }

  const left = await generationsLeftToday(accessToken);
  const draftText = typeof draft?.jobDescription === "string" ? draft.jobDescription : null;
  const initial = draftText ?? latest?.jobDescription ?? "";
  const outOfDate = latest !== null && isOutOfDate(latest.fingerprints, profile);
  const target = latest?.suggestedJobTitle && latest.suggestedCompany ? `${latest.suggestedJobTitle} at ${latest.suggestedCompany}` : null;

  // Left: the form (first, until there is a resume), actions and report; right: the PDF (FR-024a).
  return (
    <ResumeWorkspace
      side={
        <>
          {latest ? null : <JobDescriptionForm key="none" initial={initial} hasResume={false} generationsLeft={left} />}
          {latest ? (
            <>
              {/* Feature 004: a resume made from a found job names the job and links to it. */}
              {latest.sourceJob ? (
                <SourceJobNote job={latest.sourceJob} />
              ) : target ? (
                <p className="m-0 text-body text-fg-2">Tailored for {target}</p>
              ) : null}
              {outOfDate ? (
                <OutOfDateNotice />
              ) : (
                <div className="flex flex-wrap items-start gap-3">
                  <SaveResumeDialog
                    mode="save"
                    id={latest.id}
                    company={latest.suggestedCompany ?? ""}
                    jobTitle={latest.suggestedJobTitle ?? ""}
                  />
                  {/* A plain link: the route answers with a file download (US3). */}
                  <a href={`/api/resumes/${latest.id}/pdf`} className={buttonClasses("secondary")} download>
                    Download PDF
                  </a>
                </div>
              )}
              <MatchReport report={latest.report} />
              {/* Once a resume exists the job description is only needed to generate again, so it goes last. */}
              <JobDescriptionForm key={latest.id} initial={initial} hasResume generationsLeft={left} />
            </>
          ) : null}
        </>
      }
    >
      {latest ? (
        <ResumePreviewArea id={latest.id} content={latest.content} contact={profile.contact} outOfDate={outOfDate} />
      ) : (
        <ResumePlaceholder />
      )}
    </ResumeWorkspace>
  );
}
