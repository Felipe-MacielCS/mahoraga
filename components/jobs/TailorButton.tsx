"use client";

import { WandSparkles } from "lucide-react";
import { useActionState } from "react";
import { tailorFoundJob, type TailorState } from "@/app/actions/jobs";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { jobMessage } from "@/lib/jobs/messages";
import { resumeMessage } from "@/lib/resume/messages";

// "Tailor resume" on a found job (US3): generates a resume with feature 003's
// pipeline and lands on /resumes/new. Failures show where the button is.

export function TailorButton({ jobId, title }: { jobId: string; title: string }) {
  // On success the action redirects to /resumes/new; only failures come back as state.
  const [state, action, pending] = useActionState<TailorState, FormData>(tailorFoundJob, null);

  const message = state?.job
    ? jobMessage(state.job.code, { reason: state.job.reason })
    : state?.resume
      ? resumeMessage(state.resume.code, { resetsAt: state.resume.resetsAt })
      : null;

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="jobId" value={jobId} />
      <Button type="submit" size="lg" disabled={pending} icon={<WandSparkles strokeWidth={1.75} />} aria-describedby={message ? `tailor-${jobId}` : undefined}>
        Tailor resume<span className="sr-only"> for {title}</span>
      </Button>
      {pending ? (
        <span className="flex items-center gap-2 text-small text-fg-2">
          <WheelLoader size={20} label="Tailoring your resume" />
          Tailoring your resume… This can take up to a minute.
        </span>
      ) : null}
      {message ? (
        <span id={`tailor-${jobId}`}>
          <FormMessage tone="error">{message}</FormMessage>
        </span>
      ) : null}
    </form>
  );
}
