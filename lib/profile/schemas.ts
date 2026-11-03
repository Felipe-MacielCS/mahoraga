import { z } from "zod";
import { normalizeEmail } from "@/lib/auth/schemas";
import { normalizePhone } from "./phone";
import { optionalText, requiredText } from "./text";
import { hostOf, isGitHubHost, isLinkedInHost, normalizeUrl, URL_MAX } from "./urls";

// Zod schemas for every profile input (research.md §R7). Messages are profile
// error codes (lib/profile/messages.ts). Sections are added per user story.

// ---------------------------------------------------------------------------
// Contact details (User Story 1, FR-001 to FR-008). No location (FR-008).
// ---------------------------------------------------------------------------

const contactEmail = z
  .string({ error: "REQUIRED" })
  .transform(normalizeEmail)
  .pipe(z.string().min(1, { error: "REQUIRED" }).max(254, { error: "TOO_LONG" }))
  .pipe(z.email({ error: "INVALID_EMAIL" }));

const optionalPhone = optionalText(40).pipe(
  z
    .string()
    .nullable()
    .transform((value, ctx) => {
      if (value === null) return null;
      const e164 = normalizePhone(value);
      if (!e164) ctx.addIssue({ code: "custom", message: "INVALID_PHONE" });
      return e164;
    }),
);

/** An optional link, normalized to a web address, optionally limited to one site. */
const optionalLink = (site?: { isHost: (host: string) => boolean; code: "NOT_LINKEDIN" | "NOT_GITHUB" }) =>
  optionalText(URL_MAX).pipe(
    z
      .string()
      .nullable()
      .transform((value, ctx) => {
        if (value === null) return null;
        const url = normalizeUrl(value);
        if (!url) {
          ctx.addIssue({ code: "custom", message: "INVALID_URL" });
          return null;
        }
        if (url.length > URL_MAX) {
          ctx.addIssue({ code: "custom", message: "TOO_LONG" });
          return null;
        }
        if (site && !site.isHost(hostOf(url))) {
          ctx.addIssue({ code: "custom", message: site.code });
          return null;
        }
        return url;
      }),
  );

export const optionalWebLink = optionalLink();

export const contactSchema = z.object({
  fullName: requiredText(200),
  preferredName: optionalText(200),
  contactEmail,
  phone: optionalPhone,
  linkedinUrl: optionalLink({ isHost: isLinkedInHost, code: "NOT_LINKEDIN" }),
  githubUrl: optionalLink({ isHost: isGitHubHost, code: "NOT_GITHUB" }),
  websiteUrl: optionalWebLink,
});

export type ContactInput = z.infer<typeof contactSchema>;

/** The name shown on resumes (FR-007). */
export function resumeName(contact: { fullName: string; preferredName: string | null }): string {
  return contact.preferredName ?? contact.fullName;
}

// ---------------------------------------------------------------------------
// Drafts (research.md §R3, contracts/profile-actions.md "Drafts")
// ---------------------------------------------------------------------------

export const ENTRY_KINDS = ["experience", "education", "project", "course"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export type FormKey = { kind: "contact" } | { kind: EntryKind; id: string | null };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ENTRY_FORM_KEY = new RegExp(`^(${ENTRY_KINDS.join("|")}):(new|${UUID})$`);

/** `contact`, `<kind>:new` or `<kind>:<uuid>`; null for anything else. */
export function parseFormKey(raw: string): FormKey | null {
  if (raw === "contact") return { kind: "contact" };
  const match = ENTRY_FORM_KEY.exec(raw);
  if (!match) return null;
  return { kind: match[1] as EntryKind, id: match[2] === "new" ? null : match[2] };
}

export const DRAFT_VALUE_MAX = 2000;
// The table allows 32 KB of stored jsonb; checking the JSON text against a
// slightly lower limit keeps every accepted draft under it.
export const DRAFT_TOTAL_MAX = 30 * 1024;

export type DraftValue = string | boolean | string[];
export type DraftValues = Record<string, DraftValue>;

const draftValue = z.unknown().superRefine((value, ctx) => {
  if (typeof value === "boolean") return;
  if (typeof value === "string") {
    if (value.length > DRAFT_VALUE_MAX) ctx.addIssue({ code: "custom", message: "TOO_LONG" });
    return;
  }
  if (Array.isArray(value) && value.length <= 100 && value.every((item) => typeof item === "string")) {
    if (value.some((item: string) => item.length > DRAFT_VALUE_MAX)) ctx.addIssue({ code: "custom", message: "TOO_LONG" });
    return;
  }
  ctx.addIssue({ code: "custom", message: "UNKNOWN" });
});

/**
 * Lenient on purpose: no required fields and no field rules, so half-typed or
 * invalid input is kept (FR-012c). Only shape and size are checked.
 */
export const draftValuesSchema = z
  .record(z.string().regex(/^[a-zA-Z0-9_.]{1,64}$/, { error: "UNKNOWN" }), draftValue)
  .superRefine((values, ctx) => {
    if (JSON.stringify(values).length > DRAFT_TOTAL_MAX) ctx.addIssue({ code: "custom", message: "TOO_LONG" });
  })
  .transform((values) => values as DraftValues);
