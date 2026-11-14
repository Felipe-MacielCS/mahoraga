import Link from "next/link";
import type { MatchReport as Report } from "@/lib/resume/stored-schema";

// The report next to a resume (User Story 2). Requirement text comes from
// the job description, which is untrusted: React renders it as plain text.
// The user changes what a resume says only through their profile, so each
// gap links there (FR-025b).

const PROFILE_SECTION = {
  skill: "/profile#skills",
  experience: "/profile#experience",
  education: "/profile#education",
  other: "/profile",
} as const;

const linkClasses = "text-label text-fg-1 underline focus-visible:shadow-focus focus-visible:outline-none";

const KIND_LABEL = { hard: "Hard requirement", required: "Required", preferred: "Preferred" } as const;

function Group({ id, title, empty, children }: { id: string; title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="m-0 text-label text-fg-1">
        {title}
      </h3>
      {children.length > 0 ? (
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-small text-fg-1">{children}</ul>
      ) : (
        <p className="m-0 text-small text-fg-2">{empty}</p>
      )}
    </section>
  );
}

export function MatchReport({ report }: { report: Report }) {
  return (
    <section aria-label="Match report" className="flex flex-col gap-5 rounded-md bg-surface-1 p-6">
      <h2 className="m-0 text-h3 text-fg-1">How your profile matches</h2>
      {report.pageNotFull ? (
        <p className="m-0 rounded-md bg-surface-2 p-3 text-small text-fg-1">
          Your page isn&apos;t full. Mahoraga used everything in your profile that fits; add more accomplishments, projects or
          skills to fill it.
        </p>
      ) : null}
      <Group id="report-unmet" title="Requirements not found in your profile" empty="Your profile shows evidence for every requirement Mahoraga found.">
        {report.unmet.map((item) => (
          <li key={item.text}>
            {item.text} <span className="text-fg-2">({KIND_LABEL[item.kind]})</span>{" "}
            <Link href={PROFILE_SECTION[item.category ?? "other"]} className={linkClasses}>
              Add to your profile
            </Link>
          </li>
        ))}
      </Group>
      <Group id="report-not-checked" title="Not checked: your profile doesn't record this" empty="Nothing in this posting needed checking outside your profile.">
        {report.notChecked.map((item) => (
          <li key={item.text}>{item.text}</li>
        ))}
      </Group>
      <Group id="report-ideas" title="Ideas to strengthen this resume" empty="No suggestions for this job.">
        {report.suggestions.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </Group>
      <p className="m-0 text-small text-fg-2">Added something? Generate again to use it.</p>
    </section>
  );
}
