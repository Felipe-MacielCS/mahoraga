import { type JobSourceId, JOB_LIMITS, type SourceFailureCode, SOURCE_NAMES } from "./constants";
import type { JobErrorCode } from "./result";

// One plain message per job error code (contracts/job-actions.md). Kept free
// of server imports so client components can use it.

const resetTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

export function jobMessage(code: JobErrorCode, context: { resetsAt?: string; reason?: "TOO_SHORT" | "TOO_LONG" } = {}): string {
  switch (code) {
    case "PROFILE_INCOMPLETE":
      return "Add your skills, an experience or a project to your profile first, so Mahoraga knows what to look for.";
    case "SEARCH_RUNNING":
      return "A search is already running. Its results will appear here when it finishes.";
    case "DAILY_LIMIT":
      return context.resetsAt
        ? `You've used all ${JOB_LIMITS.searchesPerDay} job searches for today. You can search again ${resetTime(context.resetsAt)}.`
        : `You've used all ${JOB_LIMITS.searchesPerDay} job searches for today. Try again tomorrow.`;
    case "ALL_SOURCES_FAILED":
      return "Mahoraga couldn't reach any job source right now. Your previous results are still here; try again later.";
    case "NOT_FOUND":
      return "That job isn't in your latest search anymore.";
    case "DESCRIPTION_UNUSABLE":
      return context.reason === "TOO_LONG"
        ? "This posting's description is too long to tailor a resume from. Open the original posting and paste the role and requirements on Tailor a resume."
        : "This posting's description is too short to tailor a resume from. Open the original posting for the full details.";
    case "INVALID_PREFERENCES":
      return "Check your search preferences.";
    case "UNKNOWN":
      return "Something went wrong. Try again.";
  }
}

export const sourceName = (source: JobSourceId) => SOURCE_NAMES[source];

/** "Couldn't reach Arbeitnow" for sources that failed in a search. */
export function failedSourcesNotice(status: Partial<Record<JobSourceId, "ok" | SourceFailureCode>>): string | null {
  const failed = (Object.keys(status) as JobSourceId[]).filter((source) => status[source] && status[source] !== "ok");
  if (failed.length === 0) return null;
  const names = failed.map(sourceName);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `Couldn't reach ${list}. Results from the other sources are shown.`;
}
