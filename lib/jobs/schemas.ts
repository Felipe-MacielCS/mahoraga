import { z } from "zod";
import { JOB_LIMITS, ROLE_KINDS } from "./constants";

// Job preferences as typed in the form (contracts/job-actions.md §savePreferences).
// Messages are shown next to the field.

export const LOCATION_MESSAGE = `Location needs ${JOB_LIMITS.preferenceLocationMin} to ${JOB_LIMITS.preferenceLocationMax} characters, or leave it empty.`;

export const preferencesSchema = z.object({
  location: z
    .string()
    .trim()
    .transform((value) => value.replace(/\s+/g, " "))
    .pipe(
      z.union([
        z.literal("").transform(() => null),
        z.string().min(JOB_LIMITS.preferenceLocationMin, { error: LOCATION_MESSAGE }).max(JOB_LIMITS.preferenceLocationMax, { error: LOCATION_MESSAGE }),
      ]),
    ),
  includeRemote: z.boolean(),
  remoteOnly: z.boolean(),
  roleKinds: z.array(z.enum(ROLE_KINDS, { error: "Pick from the listed kinds of work." })).transform((kinds) => [...new Set(kinds)]),
});

export type PreferencesInput = z.input<typeof preferencesSchema>;
export type Preferences = z.output<typeof preferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = { location: null, includeRemote: true, remoteOnly: false, roleKinds: [] };
