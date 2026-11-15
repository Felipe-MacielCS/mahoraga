import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { nextUtcMidnight } from "@/db/queries/generation-events";
import { getPreferences, latestSearch, searchesLeftToday } from "@/db/queries/jobs";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { JobList } from "@/components/jobs/JobCard";
import { SearchForm } from "@/components/jobs/SearchForm";
import { SearchInProgress } from "@/components/jobs/SearchInProgress";
import { SearchStatus } from "@/components/jobs/SearchStatus";
import { buttonClasses } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import { jobMessage } from "@/lib/jobs/messages";
import { canSearch } from "@/lib/jobs/search.server";

export const metadata: Metadata = { title: "Matching jobs · Mahoraga" };

// A search refreshes sources and runs up to 3 AI review rounds within a
// 60-second budget (research.md §R7); tailoring from a card calls the AI too.
export const maxDuration = 60;

// "Matching jobs" (US1, US4, contracts/routes.md): preferences, Find jobs,
// the last search's state, and the ranked list.
export default function JobsPage() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-h1">Matching jobs</h1>
        <p className="m-0 max-w-reading text-body-lg text-fg-2">
          Mahoraga gathers public job postings, keeps the ones related to your profile, and the AI reviews each one. Ranked by how well it fits.
        </p>
      </header>
      <Suspense
        fallback={
          <div className="flex justify-center py-8">
            <WheelLoader size={40} label="Loading" />
          </div>
        }
      >
        <Jobs />
      </Suspense>
    </div>
  );
}

async function Jobs() {
  const { accessToken } = await getUserSession();
  const { profile, preferences, latest, left } = await withRls(accessToken, async (tx) => ({
    profile: await loadProfileForResume(tx),
    preferences: await getPreferences(tx),
    latest: await latestSearch(tx),
    left: await searchesLeftToday(tx),
  }));
  if (!profile.setupComplete) redirect("/setup");

  if (!canSearch(profile)) {
    // FR-002: nothing to search with yet.
    return (
      <section aria-labelledby="needs-profile" className="flex max-w-form flex-col gap-3 rounded-md bg-surface-1 p-5">
        <h2 id="needs-profile" className="m-0 text-label text-fg-1">
          Add to your profile first
        </h2>
        <p className="m-0 text-small text-fg-2">
          Mahoraga searches with your skills, experience and projects. Add at least one so it knows what to look for.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/profile#skills" className={buttonClasses("secondary", "sm")}>
            Add skills
          </Link>
          <Link href="/profile/experience/new" className={buttonClasses("secondary", "sm")}>
            Add experience
          </Link>
          <Link href="/profile/project/new" className={buttonClasses("secondary", "sm")}>
            Add a project
          </Link>
        </div>
      </section>
    );
  }

  const running = latest.search?.status === "running";
  const now = new Date();
  return (
    <>
      <SearchForm preferences={preferences} searchesLeft={left} disabled={running} />
      {left === 0 ? <FormMessage tone="info">{jobMessage("DAILY_LIMIT", { resetsAt: nextUtcMidnight(now) })}</FormMessage> : null}
      {running ? <SearchInProgress /> : <SearchStatus search={latest.search} jobCount={latest.jobs.length} />}
      <JobList jobs={latest.jobs} now={now} />
    </>
  );
}
