"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";
import { discardJob, type DiscardState } from "@/app/actions/jobs";
import { FormMessage } from "@/components/ui/FormMessage";
import { IconButton } from "@/components/ui/IconButton";
import { jobMessage } from "@/lib/jobs/messages";

// The trash button on a found job (FR-030): the job leaves the list and later
// searches skip it. It can be put back from "Discarded jobs", so no confirm step.

export function DiscardButton({ jobId, title }: { jobId: string; title: string }) {
  const [state, action, pending] = useActionState<DiscardState, FormData>(discardJob, null);
  return (
    <form action={action} className="flex shrink-0 flex-col items-end gap-2">
      <input type="hidden" name="jobId" value={jobId} />
      <IconButton type="submit" label={`Discard ${title}`} icon={<Trash2 strokeWidth={1.75} />} disabled={pending} />
      {state && !state.ok ? <FormMessage tone="error">{jobMessage(state.code)}</FormMessage> : null}
    </form>
  );
}
