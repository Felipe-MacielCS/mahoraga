import { z } from "zod";

// Zod building blocks shared by every profile schema (tasks.md T017).
// Values are trimmed; a field holding only spaces counts as empty (spec Edge
// Cases). Messages are profile error codes (lib/profile/messages.ts).

/** Trimmed text that must not be empty, at most `max` characters. */
export const requiredText = (max: number) =>
  z
    .string({ error: "REQUIRED" })
    .transform((value) => value.trim())
    .pipe(z.string().min(1, { error: "REQUIRED" }).max(max, { error: "TOO_LONG" }));

/** Trimmed text, or null when empty or missing; at most `max` characters. */
export const optionalText = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value) => (value ?? "").trim())
    .pipe(z.string().max(max, { error: "TOO_LONG" }))
    .transform((value) => (value === "" ? null : value));

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** "YYYY-MM" (a month input's value) → "YYYY-MM-01", the stored first-of-month date. */
const toFirstOfMonth = z
  .string()
  .regex(MONTH, { error: "INVALID_MONTH" })
  .transform((value) => `${value}-01`);

export const monthField = z
  .string({ error: "REQUIRED" })
  .transform((value) => value.trim())
  .pipe(z.string().min(1, { error: "REQUIRED" }))
  .pipe(toFirstOfMonth);

export const optionalMonth = z
  .string()
  .nullish()
  .transform((value) => (value ?? "").trim())
  .pipe(
    z
      .string()
      .refine((value) => value === "" || MONTH.test(value), { error: "INVALID_MONTH" })
      .transform((value) => (value === "" ? null : `${value}-01`)),
  );
