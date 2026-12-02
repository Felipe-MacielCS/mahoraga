import type { SourceJob } from "@/db/queries/resumes";
import { JOB_SOURCES, type JobSourceId, SOURCE_NAMES } from "@/lib/jobs/constants";

// Feature 004 (FR-024): a resume made from a found job says which job, with
// the same link rules as the job page: a new tab, the source named, and the
// referrer and follow kept, as Remote OK's terms ask (004 research.md §R1).

export function SourceJobNote({ job }: { job: SourceJob }) {
  const source = (JOB_SOURCES as readonly string[]).includes(job.source) ? SOURCE_NAMES[job.source as JobSourceId] : null;
  return (
    <p className="m-0 text-body text-fg-1">
      Made for: {job.title} at {job.company} ·{" "}
      <a href={job.url} target="_blank" rel="noopener" className="rounded-sm text-fg-1 underline focus-visible:shadow-focus focus-visible:outline-none">
        View original posting<span className="sr-only"> (opens in a new tab)</span>
      </a>
      {source ? <span className="text-fg-2"> on {source}</span> : null}
    </p>
  );
}
