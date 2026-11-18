import { ROLE_KIND_LABELS, type RoleKind } from "@/lib/jobs/constants";

// Small display helpers shared by the job screens.

const DAY_MS = 86_400_000;

export function postedLabel(postedAt: Date, now: Date): string {
  const days = Math.max(0, Math.floor((now.getTime() - postedAt.getTime()) / DAY_MS));
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted 1 day ago";
  return `Posted ${days} days ago`;
}

export function placeLabel(location: string | null, remote: boolean): string {
  if (remote && location && !/remote/i.test(location)) return `Remote · ${location}`;
  if (remote) return "Remote";
  return location ?? "Location not listed";
}

export const roleKindLabel = (kind: RoleKind | null) => (kind ? ROLE_KIND_LABELS[kind] : null);

export const timeLabel = (date: Date) =>
  date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" });
