import type { ReactNode } from "react";
import type { ResumeContact } from "@/lib/resume/profile";
import type { ResumeContent } from "@/lib/resume/stored-schema";
import { ResumePdfPreview } from "./ResumePdfPreview";
import { ResumeView } from "./ResumeView";

// The resume workspace (FR-024a): actions, the report and the job description
// on the left; the resume on the right, taking 7/12 of the width with the page
// fitted to it (no sideways scrolling), kept in view while the left side
// scrolls. Stacked on small screens.

export function ResumeWorkspace({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-7">
      <div className="flex w-full min-w-0 flex-1 flex-col gap-6">{side}</div>
      <div className="w-full min-w-0 lg:sticky lg:top-0 lg:w-7/12 lg:flex-none">{children}</div>
    </div>
  );
}

/** The right side: the PDF itself, or, for an out-of-date resume, its text (never the PDF, FR-031a). */
export function ResumePreviewArea({
  id,
  content,
  contact,
  outOfDate,
  label = "Resume preview",
}: {
  id: string;
  content: ResumeContent;
  contact: ResumeContact;
  outOfDate: boolean;
  label?: string;
}) {
  if (outOfDate) {
    return (
      <ResumeView content={content} contact={contact} />
    );
  }
  return (
    <section aria-label={label}>
      <ResumePdfPreview id={id} />
    </section>
  );
}

/** Before the first generation: where the resume will appear, instead of an empty column. */
export function ResumePlaceholder() {
  return (
    <div className="flex aspect-letter w-full items-center justify-center rounded-md bg-surface-1 p-6 lg:max-h-dvh">
      <p className="m-0 max-w-form text-center text-body text-fg-2">
        Your tailored resume appears here, exactly as the PDF you download.
      </p>
    </div>
  );
}
