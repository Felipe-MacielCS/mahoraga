import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { getFoundJob } from "@/db/queries/jobs";
import { JobDescription, JobDetails, OriginalPostingLink } from "@/components/jobs/JobDetails";
import { MatchExplanation } from "@/components/jobs/MatchExplanation";
import { TailorButton } from "@/components/jobs/TailorButton";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Job description · Mahoraga" };

// Tailoring from this page calls the AI (research.md §R8).
export const maxDuration = 60;

// One found job (US2, contracts/routes.md). A missing id, another user's job
// and a job from a replaced search all look the same: not found (FR-022).

type JobPageProps = { params: Promise<{ id: string }> };

export default function JobPage({ params }: JobPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-8">
          <WheelLoader size={40} label="Loading" />
        </div>
      }
    >
      <FoundJobView params={params} />
    </Suspense>
  );
}

async function FoundJobView({ params }: JobPageProps) {
  const { id } = await params;
  const { accessToken } = await getUserSession();
  const job = await withRls(accessToken, (tx) => getFoundJob(tx, id));
  if (!job) notFound();
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <Link href={`/jobs#job-${job.id}`} className="self-start rounded-sm text-small text-fg-2 underline focus-visible:shadow-focus focus-visible:outline-none">
        Back to matching jobs
      </Link>
      <JobDetails job={job} now={now} />
      <div className="flex flex-wrap items-start gap-3">
        <TailorButton jobId={job.id} title={job.title} />
        <OriginalPostingLink url={job.url} source={job.source} />
      </div>
      <MatchExplanation job={job} />
      <JobDescription text={job.description} />
    </div>
  );
}
