import type { DraftStatus as Status } from "./useDraft";

// Quiet auto-save status next to a form (FR-012c "MUST show whether the draft
// is saved"). Text only: the wheel is reserved for real loading (research.md §R10).

const copy: Record<Status, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved",
  error: "Not saved, retrying",
};

export function DraftStatus({ status }: { status: Status }) {
  return (
    <span role="status" aria-live="polite" className="text-small text-fg-2">
      {copy[status]}
    </span>
  );
}
