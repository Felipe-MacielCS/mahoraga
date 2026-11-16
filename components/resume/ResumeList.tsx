import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { ResumeCard, type ResumeCardItem } from "./ResumeCard";

// Saved resumes, newest first (FR-030, US4-2), as a grid of up to 12 per page
// (4 columns by 3 rows on wide screens), with page links below.

export type ResumeListItem = ResumeCardItem;

export const RESUMES_PER_PAGE = 12;

export function ResumeList({ items, page, pages }: { items: ResumeListItem[]; page: number; pages: number }) {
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
    <div className="flex flex-col gap-6">
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => (
          <ResumeCard key={item.id} item={item} />
        ))}
      </ul>
      {pages > 1 ? <Pagination page={page} pages={pages} /> : null}
    </div>
  );
}

const pageHref = (page: number) => (page === 1 ? "/resumes" : `/resumes?page=${page}`);

function Pagination({ page, pages }: { page: number; pages: number }) {
  return (
    <nav aria-label="Resume pages" className="flex flex-wrap items-center justify-center gap-2">
      {page > 1 ? (
        <Link href={pageHref(page - 1)} className={buttonClasses("ghost", "sm")}>
          <ChevronLeft strokeWidth={1.75} aria-hidden="true" />
          Previous
        </Link>
      ) : null}
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <Link
          key={n}
          href={pageHref(n)}
          aria-current={n === page ? "page" : undefined}
          aria-label={`Page ${n}`}
          className={cn(buttonClasses(n === page ? "primary" : "ghost", "sm"), "w-control-sm px-0")}
        >
          {n}
        </Link>
      ))}
      {page < pages ? (
        <Link href={pageHref(page + 1)} className={buttonClasses("ghost", "sm")}>
          Next
          <ChevronRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
    </nav>
  );
}
