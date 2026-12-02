import type { FoundJob } from "@/db/queries/jobs";

// Why a job fits (US2, FR-020, Constitution I): "Why it fits" lists only
// profile items, by the profile's own names, that code checked; gaps and the
// one-line reason are the AI's reading of the posting and are labelled so.

const KIND_LABEL = { skill: "Skill", experience: "Experience", project: "Project", education: "Education" } as const;

export function MatchExplanation({ job }: { job: FoundJob }) {
  if (!job.reviewed) {
    return (
      <section aria-labelledby="fit-heading" className="flex max-w-reading flex-col gap-2 rounded-md bg-surface-1 p-5">
        <h2 id="fit-heading" className="m-0 text-h3">
          Why it&apos;s listed
        </h2>
        <p className="m-0 text-body text-fg-2">
          The AI couldn&apos;t review this job. It&apos;s listed because the posting mentions terms from your profile.
        </p>
      </section>
    );
  }
  return (
    <section aria-labelledby="fit-heading" className="flex max-w-reading flex-col gap-4 rounded-md bg-surface-1 p-5">
      <div className="flex flex-col gap-2">
        <h2 id="fit-heading" className="m-0 text-h3">
          Why it fits
        </h2>
        <ul className="m-0 flex flex-col gap-1 pl-5 text-body text-fg-1" aria-label="From your profile">
          {job.matches.map((match) => (
            <li key={`${match.kind}:${match.id}`}>
              <span className="text-fg-2">{KIND_LABEL[match.kind]}:</span> {match.label}
            </li>
          ))}
        </ul>
      </div>
      {job.gaps.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-label text-fg-1">Not found in your profile</h3>
          <ul className="m-0 flex flex-col gap-1 pl-5 text-body text-fg-1">
            {job.gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {job.reason ? (
        <div className="flex flex-col gap-1">
          <h3 className="m-0 text-label text-fg-1">Mahoraga&apos;s reading of this posting</h3>
          <p className="m-0 text-body text-fg-1">{job.reason}</p>
        </div>
      ) : null}
    </section>
  );
}
