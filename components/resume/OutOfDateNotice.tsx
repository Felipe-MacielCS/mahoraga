import { resumeMessage } from "@/lib/resume/messages";

// Shown on an out-of-date resume (FR-031a): it can be read, not downloaded.
export function OutOfDateNotice() {
  return (
    <p role="status" className="m-0 rounded-md bg-surface-2 p-4 text-body text-fg-1">
      {resumeMessage("OUT_OF_DATE")}
    </p>
  );
}
