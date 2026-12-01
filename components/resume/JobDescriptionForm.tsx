"use client";

import { useActionState } from "react";
import { generateResume, type ResumeFormState } from "@/app/actions/resumes";
import { DraftStatus } from "@/components/profile/DraftStatus";
import { useDraft } from "@/components/profile/useDraft";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextArea } from "@/components/ui/TextArea";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { TAILOR_DRAFT_KEY, TAILOR_LIMITS } from "@/lib/resume/constants";
import { resumeMessage } from "@/lib/resume/messages";

// Paste a job description and generate (User Story 1, contracts/routes.md).
// What is typed is auto-saved as the `tailor` draft (FR-004).

type Props = {
  initial: string;
  hasResume: boolean;
  generationsLeft: number;
};

const LABEL = "Job description";

export function JobDescriptionForm({ initial, hasResume, generationsLeft }: Props) {
  const draft = useDraft<{ jobDescription: string }>(TAILOR_DRAFT_KEY, { jobDescription: initial });
  const [state, action, pending] = useActionState<ResumeFormState, FormData>(async (prev, formData) => {
    await draft.settle();
    let result: ResumeFormState;
    try {
      result = await generateResume(prev, formData);
    } catch {
      result = { ok: false, code: "AI_UNAVAILABLE" };
    }
    if (!result?.ok) draft.resume();
    return result;
  }, null);

  const failure = state && !state.ok ? state : null;
  const message = failure
    ? resumeMessage(failure.code, {
        label: LABEL,
        min: TAILOR_LIMITS.jobDescriptionMin,
        max: failure.max ?? TAILOR_LIMITS.jobDescriptionMax,
        resetsAt: failure.resetsAt,
      })
    : undefined;
  const length = draft.values.jobDescription.length;

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <TextArea
        name="jobDescription"
        label={LABEL}
        rows={16}
        value={draft.values.jobDescription}
        onChange={(event) => draft.setField("jobDescription", event.target.value)}
        error={failure?.field === "jobDescription" ? message : undefined}
        hint={`Paste the whole posting. ${length.toLocaleString("en-US")} of ${TAILOR_LIMITS.jobDescriptionMax.toLocaleString("en-US")} characters.`}
      />
      {failure && failure.field !== "jobDescription" ? <FormMessage tone="error">{message}</FormMessage> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || generationsLeft === 0}>
          {hasResume ? "Generate again" : "Generate resume"}
        </Button>
        {Number.isFinite(generationsLeft) ? (
          <span className="text-small text-fg-2">
            {generationsLeft === 1 ? "1 generation left today" : `${generationsLeft} generations left today`}
          </span>
        ) : null}
        <DraftStatus status={draft.status} />
      </div>
      {pending ? (
        <div className="flex items-center gap-3">
          <WheelLoader size={32} label="Generating your resume" />
          <p className="m-0 text-small text-fg-2">Generating your resume… This can take up to a minute.</p>
        </div>
      ) : null}
    </form>
  );
}
