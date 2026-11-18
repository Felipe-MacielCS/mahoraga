import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

// Saved resumes, newest first (FR-030, US4-2): company, job title, date,
// and whether the profile changed since (FR-031a).

export type ResumeListItem = { id: string; company: string; jobTitle: string; createdAt: Date; outOfDate: boolean };

const dateLabel = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function ResumeList({ items }: { items: ResumeListItem[] }) {
  if (items.length === 0) {
    return (
      <div className="flex max-w-form flex-col gap-3 rounded-md bg-surface-1 p-5">
        <p className="m-0 text-body text-fg-1">You haven&apos;t saved any resumes yet.</p>
        <div>
          <Link href="/resumes/new" className={buttonClasses("primary", "sm")}>
            Tailor a resume
          </Link>
        </div>
      </div>
    );
  }
  return (
    <ul className="m-0 flex max-w-reading list-none flex-col gap-3 p-0">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-1 rounded-md bg-surface-1 p-4">
          <Link
            href={`/resumes/${item.id}`}
            className="rounded-sm text-label text-fg-1 underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {item.jobTitle} at {item.company}
          </Link>
          <span className="flex flex-wrap items-center gap-3 text-small text-fg-2">
            <span>Created {dateLabel(item.createdAt)}</span>
            {item.outOfDate ? <span className="rounded-pill bg-surface-2 px-2 text-fg-1">Out of date</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
