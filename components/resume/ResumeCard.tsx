"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteResume } from "@/app/actions/resumes";
import { DeleteConfirm } from "@/components/profile/DeleteConfirm";
import { Button, buttonClasses } from "@/components/ui/Button";
import type { ProfileResult } from "@/lib/profile/result";

// One saved resume in the "My resumes" grid (FR-030): the job title, which
// opens the resume, the company and date in the middle; Download and Delete
// at the bottom. An out-of-date resume can be opened but not downloaded until
// it is regenerated (FR-031a), so its Download button is disabled.

export type ResumeCardItem = { id: string; company: string; jobTitle: string; createdAt: Date; outOfDate: boolean };

const dateLabel = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function ResumeCard({ item }: { item: ResumeCardItem }) {
  const router = useRouter();
  const name = `${item.jobTitle} at ${item.company}`;
  const outOfDateId = `out-of-date-${item.id}`;
  return (
    <li className="flex flex-col gap-5 rounded-lg bg-surface-2 p-5 text-center transition-shadow hover:shadow-ledge-sm">
      <div className="flex flex-1 flex-col items-center justify-center gap-2 pt-3">
        <Link
          href={`/resumes/${item.id}`}
          className="rounded-sm text-h3 text-fg-1 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {item.jobTitle}
          <span className="sr-only"> at {item.company}</span>
        </Link>
        <span className="text-body text-fg-2">{item.company}</span>
        <span className="text-small text-fg-2">Created {dateLabel(item.createdAt)}</span>
        {item.outOfDate ? (
          <span id={outOfDateId} className="rounded-pill bg-surface-3 px-3 py-1 text-small text-fg-1">
            Out of date: open it to regenerate
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-start justify-center gap-3">
        {item.outOfDate ? (
          <Button variant="secondary" size="sm" disabled aria-describedby={outOfDateId} icon={<Download strokeWidth={1.75} />}>
            Download<span className="sr-only"> {name}</span>
          </Button>
        ) : (
          <a href={`/api/resumes/${item.id}/pdf`} download className={buttonClasses("secondary", "sm")}>
            <Download strokeWidth={1.75} aria-hidden="true" />
            Download<span className="sr-only"> {name}</span>
          </a>
        )}
        <DeleteConfirm
          name={name}
          onConfirm={async (): Promise<ProfileResult> => {
            const result = await deleteResume(item.id);
            return result.ok ? { ok: true } : { ok: false, code: result.code === "NOT_FOUND" ? "NOT_FOUND" : "UNKNOWN" };
          }}
          onDeleted={() => router.refresh()}
        />
      </div>
    </li>
  );
}
