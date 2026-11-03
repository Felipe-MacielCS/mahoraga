// Error codes returned by the profile actions (contracts/profile-actions.md)
// and the one message each code shows. Every message names the field so the
// user can fix it without guessing (SC-007). TOO_LONG also states the limit
// (spec Edge Case "Very long text").

export const PROFILE_ERROR_CODES = [
  "REQUIRED",
  "TOO_LONG",
  "INVALID_EMAIL",
  "INVALID_PHONE",
  "INVALID_URL",
  "NOT_LINKEDIN",
  "NOT_GITHUB",
  "INVALID_MONTH",
  "END_BEFORE_START",
  "INVALID_GPA",
  "GPA_SCALE_REQUIRED",
  "INVALID_GRADE",
  "INVALID_CREDITS",
  "ACCOMPLISHMENT_REQUIRED",
  "DUPLICATE_SKILL",
  "SCHOOL_REQUIRED",
  "LIMIT_REACHED",
  "NOT_FOUND",
  "UNKNOWN",
] as const;

export type ProfileErrorCode = (typeof PROFILE_ERROR_CODES)[number];

export function isProfileErrorCode(value: string): value is ProfileErrorCode {
  return (PROFILE_ERROR_CODES as readonly string[]).includes(value);
}

type MessageContext = {
  /** The field's visible label, for example "Full name". */
  label: string;
  /** Length limit, sent with TOO_LONG. */
  max?: number;
};

export function profileMessage(code: ProfileErrorCode, { label, max }: MessageContext): string {
  switch (code) {
    case "REQUIRED":
      return `${label} is required.`;
    case "TOO_LONG":
      return max ? `${label} can be at most ${max} characters.` : `${label} is too long.`;
    case "INVALID_EMAIL":
      return "Enter an email address, like you@example.com.";
    case "INVALID_PHONE":
      return "Enter a phone number, like (555) 123-4567 or +44 20 7946 0958.";
    case "INVALID_URL":
      return `${label} must be a web address, like example.com.`;
    case "NOT_LINKEDIN":
      return "Enter a LinkedIn address, like linkedin.com/in/your-name.";
    case "NOT_GITHUB":
      return "Enter a GitHub address, like github.com/your-name.";
    case "INVALID_MONTH":
      return `${label} must be a month and year.`;
    case "END_BEFORE_START":
      return `${label} can't be before the start month.`;
    case "INVALID_GPA":
      return "Enter a GPA from 0 up to the scale you chose, with at most 2 decimal places.";
    case "GPA_SCALE_REQUIRED":
      return "Choose the GPA scale.";
    case "INVALID_GRADE":
      return "Choose a grade from the list, or leave it empty if the course is in progress.";
    case "INVALID_CREDITS":
      return "Credits must be a number from 0 to 99.99.";
    case "ACCOMPLISHMENT_REQUIRED":
      return "Add at least one accomplishment.";
    case "DUPLICATE_SKILL":
      return "That skill is already listed.";
    case "SCHOOL_REQUIRED":
      return "Add a school in the Education section first.";
    case "LIMIT_REACHED":
      return "You've reached the limit for this section. Remove an entry to add another.";
    case "NOT_FOUND":
      return "That entry doesn't exist.";
    case "UNKNOWN":
      return "Something went wrong. Your typing is kept; try again.";
  }
}

// Transcript upload failures (contracts/transcript-import.md "Errors"). Each
// one also says the courses can be added by hand (FR-019f, US7-6).
const importMessages: Record<string, string> = {
  FILE_TOO_LARGE: "That file is over 4 MB.",
  NOT_PDF: "That file is not a PDF.",
  UNREADABLE: "That PDF could not be read. It may be damaged or password-protected.",
  NO_TEXT: "That PDF has no text to read. It may be a scanned image.",
  NO_COURSES: "No courses were found in that PDF.",
  NOT_FOUND: "That school does not exist.",
  UNAUTHORIZED: "Your session ended. Sign in again.",
  UNKNOWN: "Something went wrong reading that file.",
};

export function transcriptImportMessage(code: string): string {
  return `${importMessages[code] ?? importMessages.UNKNOWN} You can add courses by hand below.`;
}
