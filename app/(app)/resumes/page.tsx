import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { listSavedPage } from "@/db/queries/resumes";
import { RESUMES_PER_PAGE, ResumeList } from "@/components/resume/ResumeList";
import { buttonClasses } from "@/components/ui/Button";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import { isOutOfDate } from "@/lib/resume/fingerprint";

export const metadata: Metadata = { title: "My resumes · Mahoraga" };

// Saved resumes, newest first (US4-2, FR-030), 12 to a page in a grid. Only
// the page shown is loaded; the profile is loaded once and each resume is
// checked against it in memory (research.md §R8).

type ResumesPageProps = { searchParams: Promise<{ page?: string | string[] }> };

export default function ResumesPage({ searchParams }: ResumesPageProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-h1">My resumes</h1>
        <Link href="/resumes/new" className={buttonClasses("primary")}>
          Tailor a resume
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="flex justify-center py-8">
            <WheelLoader size={40} label="Loading" />
          </div>
        }
      >
        <SavedResumes searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SavedResumes({ searchParams }: ResumesPageProps) {
  const { page: pageParam } = await searchParams;
  const requested = Number(Array.isArray(pageParam) ? pageParam[0] : pageParam) || 1;
  const { accessToken } = await getUserSession();
  const { saved, profile } = await withRls(accessToken, async (tx) => ({
    saved: await listSavedPage(tx, requested, RESUMES_PER_PAGE),
    profile: await loadProfileForResume(tx),
  }));
  return (
    <ResumeList
      page={saved.page}
      pages={saved.pages}
      items={saved.items.map((resume) => ({
        id: resume.id,
        company: resume.company,
        jobTitle: resume.jobTitle,
        createdAt: resume.createdAt,
        outOfDate: isOutOfDate(resume.fingerprints, profile),
      }))}
    />
  );
}
