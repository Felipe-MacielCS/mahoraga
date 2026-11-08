import type { Profile } from "@/db/queries/profile";
import { formatPhone } from "@/lib/profile/phone";
import type { DraftValues } from "@/lib/profile/schemas";
import type { ContactValues } from "./ContactForm";

// Contact form values for the setup step and the profile page.

export function savedContact(profile: Profile | null, signInEmail: string): ContactValues {
  return {
    fullName: profile?.fullName ?? "",
    preferredName: profile?.preferredName ?? "",
    // FR-003: pre-filled with the sign-in email until contact details are saved.
    contactEmail: profile?.contactEmail ?? signInEmail,
    phone: profile?.phone ? formatPhone(profile.phone) : "",
    linkedinUrl: profile?.linkedinUrl ?? "",
    githubUrl: profile?.githubUrl ?? "",
    websiteUrl: profile?.websiteUrl ?? "",
  };
}

/** A draft's text values laid over the saved ones (drafts may hold any subset). */
export function withDraft(saved: ContactValues, draft: DraftValues | null): ContactValues {
  if (!draft) return saved;
  const merged = { ...saved };
  for (const key of Object.keys(saved) as (keyof ContactValues)[]) {
    const value = draft[key];
    if (typeof value === "string") merged[key] = value;
  }
  return merged;
}
