import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { listDiscarded } from "@/db/queries/jobs";
import { postedLabel, placeLabel } from "@/components/jobs/format";
import { OriginalPostingLink } from "@/components/jobs/JobDetails";
import { RestoreButton } from "@/components/jobs/RestoreButton";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Discarded jobs · Mahoraga" };

// Jobs the user discarded (FR-030). Searches leave them out until they're put
// back here; each stays while its posting is under 30 days old.
export default function DiscardedJobsPage() {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/jobs" className="self-start rounded-sm text-small text-fg-2 underline focus-visible:shadow-focus focus-visible:outline-none">
        Back to matching jobs
      </Link>
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-h1">Discarded jobs</h1>
        <p className="m-0 max-w-reading text-body-lg text-fg-2">
          Searches leave these jobs out. Put one back and it can show up again from your next search. A job leaves this list once its posting is over 30 days old.
        </p>
      </header>
      <Suspense
        fallback={
          <div className="flex justify-center py-8">
            <WheelLoader size={40} label="Loading" />
          </div>
        }
      >
        <DiscardedList />
      </Suspense>
    </div>
  );
}

async function DiscardedList() {
  const { accessToken } = await getUserSession();
  const jobs = await withRls(accessToken, (tx) => listDiscarded(tx));
  if (jobs.length === 0) return <p className="m-0 text-body text-fg-2">You haven&apos;t discarded any jobs.</p>;
  const now = new Date();
  return (
    <ol className="m-0 flex max-w-reading list-none flex-col gap-3 p-0">
      {jobs.map((job) => (
        <li key={job.id} className="flex flex-col gap-4 rounded-md bg-surface-2 p-5">
          <div className="flex flex-col gap-1">
            <span className="text-small text-fg-2">
              {job.company} · {postedLabel(job.postedAt, now)}
            </span>
            <h2 className="m-0 text-h3 text-fg-1">{job.title}</h2>
            <span className="text-small text-fg-2">{placeLabel(job.location, job.remote)}</span>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <RestoreButton discardedId={job.id} title={job.title} />
            <OriginalPostingLink url={job.url} source={job.source} />
          </div>
        </li>
      ))}
    </ol>
  );
}
