"use client";

import { useActionState, useState } from "react";
import { renameResume, type ResumeFormState, saveResume } from "@/app/actions/resumes";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/TextField";
import { TAILOR_LIMITS } from "@/lib/resume/constants";
import { resumeMessage } from "@/lib/resume/messages";

// Company and job title for a resume: "Save resume" on an unsaved resume
// (FR-028, pre-filled from the job description) and "Rename" on a saved one
// (US4-4). An inline panel, like the profile's forms, not a modal.

type Props = {
  mode: "save" | "rename";
  id: string;
  company: string;
  jobTitle: string;
};

const LABELS = { company: "Company", jobTitle: "Job title" } as const;
const MAX = { company: TAILOR_LIMITS.companyMax, jobTitle: TAILOR_LIMITS.jobTitleMax } as const;

export function SaveResumeDialog({ mode, id, company, jobTitle }: Props) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ResumeFormState, FormData>(async (prev, formData) => {
    const result = await (mode === "save" ? saveResume : renameResume)(prev, formData);
    if (result?.ok) setOpen(false);
    return result;
  }, null);

  if (!open) {
    return (
      <Button variant={mode === "save" ? "primary" : "secondary"} onClick={() => setOpen(true)}>
        {mode === "save" ? "Save resume" : "Rename"}
      </Button>
    );
  }

  const failure = state && !state.ok ? state : null;
  const errorFor = (name: keyof typeof LABELS) =>
    failure?.field === name ? resumeMessage(failure.code, { label: LABELS[name], max: MAX[name] }) : undefined;
  const formError = failure && !failure.field ? resumeMessage(failure.code) : undefined;

  return (
    <form action={action} noValidate className="flex w-full max-w-form flex-col gap-4 rounded-md bg-surface-2 p-4">
      <input type="hidden" name="id" value={id} />
      <TextField name="company" label={LABELS.company} defaultValue={company} error={errorFor("company")} autoComplete="organization" />
      <TextField name="jobTitle" label={LABELS.jobTitle} defaultValue={jobTitle} error={errorFor("jobTitle")} autoComplete="organization-title" />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending}>
          Save
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
