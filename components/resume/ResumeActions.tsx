"use client";

import { useRouter } from "next/navigation";
import { useActionState, useTransition } from "react";
import { deleteResume, discardRegeneration, regenerateResume, type ResumeFormState, saveResume } from "@/app/actions/resumes";
import { DeleteConfirm } from "@/components/profile/DeleteConfirm";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { WheelLoader } from "@/components/ui/WheelLoader";
import type { ProfileResult } from "@/lib/profile/result";
import { resumeMessage } from "@/lib/resume/messages";

// Buttons on a saved resume's page (US4-5 to US4-7).

/** Delete with the shared confirm panel (FR-030), then back to the list. */
export function ResumeDelete({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <DeleteConfirm
      name={name}
      onConfirm={async (): Promise<ProfileResult> => {
        const result = await deleteResume(id);
        return result.ok ? { ok: true } : { ok: false, code: result.code === "NOT_FOUND" ? "NOT_FOUND" : "UNKNOWN" };
      }}
      onDeleted={() => router.push("/resumes")}
    />
  );
}

/** Regenerate from the saved job description (FR-031b). Counts toward the daily limit. */
export function RegenerateButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ResumeFormState, FormData>(regenerateResume, null);
  const failure = state && !state.ok ? state : null;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <Button type="submit" variant="secondary" disabled={pending}>
          Regenerate
        </Button>
      </div>
      {pending ? (
        <div className="flex items-center gap-3">
          <WheelLoader size={32} label="Regenerating your resume" />
          <p className="m-0 text-small text-fg-2">Regenerating your resume… This can take up to a minute.</p>
        </div>
      ) : null}
      {failure ? <FormMessage tone="error">{resumeMessage(failure.code, { resetsAt: failure.resetsAt })}</FormMessage> : null}
    </form>
  );
}

/** "Save and replace" or "Discard" for a regeneration shown under the saved resume. */
export function RegenerationChoice({ id, company, jobTitle }: { id: string; company: string; jobTitle: string }) {
  const [state, action, pending] = useActionState<ResumeFormState, FormData>(saveResume, null);
  const [discarding, startDiscard] = useTransition();
  const failure = state && !state.ok ? state : null;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="company" value={company} />
      <input type="hidden" name="jobTitle" value={jobTitle} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending} disabled={discarding}>
          Save and replace
        </Button>
        <Button variant="ghost" disabled={pending} loading={discarding} onClick={() => startDiscard(async () => void (await discardRegeneration(id)))}>
          Discard
        </Button>
      </div>
      {failure ? <FormMessage tone="error">{resumeMessage(failure.code)}</FormMessage> : null}
    </form>
  );
}
