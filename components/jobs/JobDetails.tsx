import { ArrowUpRight } from "lucide-react";
import type { FoundJob } from "@/db/queries/jobs";
import { buttonClasses } from "@/components/ui/Button";
import { MatchScore } from "@/components/ui/MatchScore";
import { SOURCE_NAMES } from "@/lib/jobs/constants";
import { placeLabel, postedLabel, roleKindLabel } from "./format";

// One found job's details and full posting (US2, FR-020, FR-021). The
// description is plain text rendered by React (never HTML), with its line
// breaks kept. The original-posting link names its source and keeps the
// referrer and follow, as Remote OK's terms ask (research.md §R1).

export function OriginalPostingLink({ url, source, className }: { url: string; source: keyof typeof SOURCE_NAMES; className?: string }) {
  return (
    <span className={className ?? "inline-flex flex-wrap items-center gap-2"}>
      <a href={url} target="_blank" rel="noopener" className={buttonClasses("secondary", "lg")}>
        View original posting
        <ArrowUpRight strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <span className="text-small text-fg-2">on {SOURCE_NAMES[source]}</span>
    </span>
  );
}

export function JobDetails({ job, now }: { job: FoundJob; now: Date }) {
  const kind = roleKindLabel(job.roleKind);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-body text-fg-2">
          {job.company} · {placeLabel(job.location, job.remote)}
        </span>
        <h1 className="m-0 text-h1">{job.title}</h1>
        <dl className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-small text-fg-2">
          {kind ? (
            <div className="flex gap-1">
              <dt>Kind:</dt>
              <dd className="m-0 text-fg-1">{kind}</dd>
            </div>
          ) : null}
          <div className="flex gap-1">
            <dt className="sr-only">Posted:</dt>
            <dd className="m-0 text-fg-1">{postedLabel(job.postedAt, now)}</dd>
          </div>
          <div className="flex gap-1">
            <dt>Source:</dt>
            <dd className="m-0 text-fg-1">{SOURCE_NAMES[job.source]}</dd>
          </div>
        </dl>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <MatchScore value={job.matchLevel} />
        {job.reviewed ? null : <span className="rounded-pill bg-surface-3 px-3 py-1 text-small text-fg-1">Not reviewed by the AI</span>}
      </div>
    </div>
  );
}

export function JobDescription({ text }: { text: string }) {
  return (
    <section aria-labelledby="description-heading" className="flex flex-col gap-3">
      <h2 id="description-heading" className="m-0 text-h2">
        Job description
      </h2>
      <div className="max-w-reading whitespace-pre-line rounded-md bg-surface-1 p-5 text-body text-fg-1" data-testid="job-description">
        {text}
      </div>
    </section>
  );
}
