import "server-only";
import type { EntryKind } from "@/lib/profile/schemas";
import { educationEntries, experienceEntries, projectEntries, transcriptCourses } from "../schema";

// The table behind each kind of profile entry (form keys, drafts, deletes).
export const entryTables = {
  experience: experienceEntries,
  education: educationEntries,
  project: projectEntries,
  course: transcriptCourses,
} satisfies Record<EntryKind, unknown>;
