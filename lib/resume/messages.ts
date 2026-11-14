// Error codes returned by the resume actions (contracts/resume-actions.md) and
// the one message each code shows. Unavailable, timed out and over quota share
// one message on purpose (FR-032); an answer that came back incomplete or
// malformed gets its own, since trying again with a shorter posting helps.
// The generation event keeps the exact outcome.

export const RESUME_ERROR_CODES = [
  "REQUIRED",
  "TOO_SHORT",
  "TOO_LONG",
  "PROFILE_INCOMPLETE",
  "DAILY_LIMIT",
  "AI_UNAVAILABLE",
  "AI_INCOMPLETE",
  "GENERATION_REJECTED",
  "SAVED_LIMIT",
  "OUT_OF_DATE",
  "NOT_FOUND",
  "UNKNOWN",
] as const;

export type ResumeErrorCode = (typeof RESUME_ERROR_CODES)[number];

export function isResumeErrorCode(value: string): value is ResumeErrorCode {
  return (RESUME_ERROR_CODES as readonly string[]).includes(value);
}

type MessageContext = {
  /** The field's visible label, for example "Job description". */
  label?: string;
  min?: number;
  max?: number;
  /** ISO time the daily limit resets, sent with DAILY_LIMIT. */
  resetsAt?: string;
};

const resetTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

export function resumeMessage(code: ResumeErrorCode, { label = "This field", min, max, resetsAt }: MessageContext = {}): string {
  switch (code) {
    case "REQUIRED":
      return `${label} is required.`;
    case "TOO_SHORT":
      return min
        ? `${label} needs at least ${min.toLocaleString("en-US")} characters. Paste the whole job posting.`
        : `${label} is too short.`;
    case "TOO_LONG":
      return max ? `${label} can be at most ${max.toLocaleString("en-US")} characters.` : `${label} is too long.`;
    case "PROFILE_INCOMPLETE":
      return "Add at least one experience or project with an accomplishment to your profile first.";
    case "DAILY_LIMIT":
      return resetsAt
        ? `You've used all 20 resume generations for today. You can generate again ${resetTime(resetsAt)}.`
        : "You've used all 20 resume generations for today. Try again tomorrow.";
    case "AI_UNAVAILABLE":
      return "Mahoraga couldn't reach the AI service. Try again in a few minutes.";
    case "AI_INCOMPLETE":
      return "The AI's answer was cut off before it finished. Try again; if it keeps happening, paste only the role, responsibilities and requirements.";
    case "GENERATION_REJECTED":
      return "Mahoraga couldn't generate a resume it could verify against your profile. Try again, or add more detail to your accomplishments.";
    case "SAVED_LIMIT":
      return "You have 100 saved resumes, the most you can keep. Delete one before saving another.";
    case "OUT_OF_DATE":
      return "Your profile changed since this resume was made. Regenerate it to download.";
    case "NOT_FOUND":
      return "That resume doesn't exist.";
    case "UNKNOWN":
      return "Something went wrong. Try again.";
  }
}
