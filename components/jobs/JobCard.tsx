import Link from "next/link";
import type { FoundJob } from "@/db/queries/jobs";
import { buttonClasses } from "@/components/ui/Button";
import { MatchScore } from "@/components/ui/MatchScore";
import { SOURCE_NAMES } from "@/lib/jobs/constants";
import { DiscardButton } from "./DiscardButton";
import { placeLabel, postedLabel, roleKindLabel } from "./format";
import { ScrollToHash } from "./ScrollToHash";
import { TailorButton } from "./TailorButton";

// One found job (US1, contracts/routes.md): title, company and posted date,
// place and role kind, source, the match meter, the two actions, and a trash
// button to discard it (FR-030). The
// anchor id lets "Back to matching jobs" return to this card.

export function JobCard({ job, now }: { job: FoundJob; now: Date }) {
  const kind = roleKindLabel(job.roleKind);
  return (
    <li id={`job-${job.id}`} className="flex scroll-mt-5 flex-col gap-4 rounded-md bg-surface-1 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-small text-fg-2">
            {job.company} · {postedLabel(job.postedAt, now)}
          </span>
          <h2 className="m-0 text-h3 text-fg-1">{job.title}</h2>
          <span className="text-small text-fg-2">
            {placeLabel(job.location, job.remote)}
            {kind ? ` · ${kind}` : ""} · on {SOURCE_NAMES[job.source]}
          </span>
        </div>
        <DiscardButton jobId={job.id} title={job.title} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <MatchScore value={job.matchLevel} />
        {job.reviewed ? null : <span className="rounded-pill bg-surface-3 px-3 py-1 text-small text-fg-1">Not reviewed by the AI</span>}
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <Link href={`/jobs/${job.id}`} className={buttonClasses("secondary", "lg")}>
          Read job description<span className="sr-only"> for {job.title}</span>
        </Link>
        <TailorButton jobId={job.id} title={job.title} />
      </div>
    </li>
  );
}

export function JobList({ jobs, now }: { jobs: FoundJob[]; now: Date }) {
  if (jobs.length === 0) return null;
  return (
    <section aria-labelledby="job-list-heading" className="flex flex-col gap-3">
      <h2 id="job-list-heading" className="sr-only">
        Jobs found
      </h2>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {jobs.map((job) => (
          <JobCard key={job.id} job={job} now={now} />
        ))}
      </ol>
      <ScrollToHash />
    </section>
  );
}
