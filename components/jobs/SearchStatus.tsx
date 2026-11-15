import type { SearchSummary } from "@/db/queries/jobs";
import { FormMessage } from "@/components/ui/FormMessage";
import { failedSourcesNotice, jobMessage } from "@/lib/jobs/messages";
import { timeLabel } from "./format";

// The state of the last search (US1, edge cases): when it ran, any source
// that failed, and what to do when nothing matched or every source was down.

export function SearchStatus({ search, jobCount }: { search: SearchSummary | null; jobCount: number }) {
  if (!search) {
    return <p className="m-0 text-body text-fg-2">No search yet. Set what you&apos;re looking for, then find jobs.</p>;
  }
  const notice = search.status === "failed" ? null : failedSourcesNotice(search.sourceStatus);
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <p className="m-0 text-small text-fg-2">Last search: {timeLabel(search.finishedAt ?? search.startedAt)}</p>
      {search.status === "failed" ? <FormMessage tone="error">{jobMessage("ALL_SOURCES_FAILED")}</FormMessage> : null}
      {notice ? <FormMessage tone="info">{notice}</FormMessage> : null}
      {search.aiReview === "unavailable" || search.aiReview === "partial" ? (
        <FormMessage tone="info">
          The AI couldn&apos;t review every job this time. Jobs marked &ldquo;Not reviewed by the AI&rdquo; are ranked by how well they match your profile&apos;s terms.
        </FormMessage>
      ) : null}
      {search.status === "no_results" && jobCount === 0 ? (
        <section aria-labelledby="no-results" className="flex max-w-reading flex-col gap-2 rounded-md bg-surface-1 p-5">
          <h2 id="no-results" className="m-0 text-label text-fg-1">
            No matching jobs
          </h2>
          <ul className="m-0 flex flex-col gap-1 pl-5 text-small text-fg-2">
            <li>Allow remote jobs, or clear the location.</li>
            <li>Choose more kinds of work, or none for any.</li>
            <li>Add more skills to your profile; they are what Mahoraga searches for.</li>
          </ul>
        </section>
      ) : null}
    </div>
  );
}
