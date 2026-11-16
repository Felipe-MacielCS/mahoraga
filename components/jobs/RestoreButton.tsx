"use client";

import { Undo2 } from "lucide-react";
import { useActionState } from "react";
import { type DiscardState, restoreJob } from "@/app/actions/jobs";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { jobMessage } from "@/lib/jobs/messages";

// "Put back" on a discarded job (FR-030): it can appear again from the next search.

export function RestoreButton({ discardedId, title }: { discardedId: string; title: string }) {
  const [state, action, pending] = useActionState<DiscardState, FormData>(restoreJob, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="discardedId" value={discardedId} />
      <Button type="submit" variant="secondary" size="lg" disabled={pending} icon={<Undo2 strokeWidth={1.75} />}>
        Put back in my searches<span className="sr-only">: {title}</span>
      </Button>
      {state && !state.ok ? <FormMessage tone="error">{jobMessage(state.code)}</FormMessage> : null}
    </form>
  );
}
