import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { getLatestUnsaved, getResume } from "@/db/queries/resumes";
import { RegenerateButton, RegenerationChoice, ResumeDelete } from "@/components/resume/ResumeActions";
import { OutOfDateNotice } from "@/components/resume/OutOfDateNotice";
import { MatchReport } from "@/components/resume/MatchReport";
import { ResumePreviewArea, ResumeWorkspace } from "@/components/resume/ResumePanel";
import { SaveResumeDialog } from "@/components/resume/SaveResumeDialog";
import { SourceJobNote } from "@/components/resume/SourceJobNote";
import { buttonClasses } from "@/components/ui/Button";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import { isOutOfDate } from "@/lib/resume/fingerprint";

export const metadata: Metadata = { title: "Resume · Mahoraga" };

// Regenerating calls the AI (research.md §R9).
export const maxDuration = 60;

// One saved resume (US4-3 to US4-7, contracts/routes.md). A missing id and
// another user's id look the same: not found (FR-035).

type ResumePageProps = { params: Promise<{ id: string }> };

export default function ResumePage({ params }: ResumePageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-8">
          <WheelLoader size={40} label="Loading" />
        </div>
      }
    >
      <SavedResume params={params} />
    </Suspense>
  );
}

async function SavedResume({ params }: ResumePageProps) {
  const { id } = await params;
  const { accessToken } = await getUserSession();
  const { resume, latest, profile } = await withRls(accessToken, async (tx) => ({
    resume: await getResume(tx, id),
    latest: await getLatestUnsaved(tx),
    profile: await loadProfileForResume(tx),
  }));
  if (!resume || resume.status !== "saved" || !profile.contact) notFound();

  const company = resume.company ?? "";
  const jobTitle = resume.jobTitle ?? "";
  const name = `${jobTitle} at ${company}`;
  const outOfDate = isOutOfDate(resume.fingerprints, profile);
  const regeneration = latest?.regeneratesId === resume.id ? latest : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/resumes" className="text-small text-fg-2 underline">
          My resumes
        </Link>
        <h1 className="m-0 text-h1">{name}</h1>
        {/* Feature 004 (FR-024). */}
        {resume.sourceJob ? <SourceJobNote job={resume.sourceJob} /> : null}
      </div>

      {regeneration ? (
        <section aria-label="Regenerated resume" className="flex flex-col gap-5 rounded-md bg-surface-2 p-5">
          <ResumeWorkspace
            side={
              <>
                <h2 className="m-0 text-h2">Regenerated resume</h2>
                <p className="m-0 text-body text-fg-2">Save it to replace the resume below, or discard it.</p>
                <RegenerationChoice id={regeneration.id} company={company} jobTitle={jobTitle} />
                <MatchReport report={regeneration.report} />
              </>
            }
          >
            <ResumePreviewArea
              id={regeneration.id}
              content={regeneration.content}
              contact={profile.contact}
              outOfDate={isOutOfDate(regeneration.fingerprints, profile)}
              label="Regenerated resume preview"
            />
          </ResumeWorkspace>
        </section>
      ) : null}

      <ResumeWorkspace
        side={
          <>
            <div className="flex flex-wrap items-start gap-3">
              {outOfDate ? null : (
                <a href={`/api/resumes/${resume.id}/pdf`} className={buttonClasses("primary")} download>
                  Download PDF
                </a>
              )}
              <SaveResumeDialog mode="rename" id={resume.id} company={company} jobTitle={jobTitle} />
              <ResumeDelete id={resume.id} name={name} />
            </div>
            {outOfDate ? <OutOfDateNotice /> : null}
            <RegenerateButton id={resume.id} />
            <MatchReport report={resume.report} />
            <details className="rounded-md bg-surface-1 p-4">
              <summary className="cursor-pointer text-label text-fg-1">Job description</summary>
              <p className="m-0 mt-3 whitespace-pre-wrap text-body text-fg-1">{resume.jobDescription}</p>
            </details>
          </>
        }
      >
        <ResumePreviewArea id={resume.id} content={resume.content} contact={profile.contact} outOfDate={outOfDate} />
      </ResumeWorkspace>
    </div>
  );
}
