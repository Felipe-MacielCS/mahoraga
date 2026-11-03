"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import type { ProfileResult } from "@/lib/profile/result";
import { profileMessage } from "@/lib/profile/messages";

// Asks before deleting anything (FR-015): an inline panel, not a modal. Focus
// moves to Cancel when it opens; Escape cancels and returns focus to Delete.

type DeleteConfirmProps = {
  /** What is being deleted, as the user knows it ("Software Intern"). */
  name: string;
  /** An extra warning line, e.g. "Its 3 courses will also be deleted." */
  extra?: string;
  onConfirm: () => Promise<ProfileResult>;
  /** Called after a successful delete (e.g. leave the entry's page). */
  onDeleted?: () => void;
};

export function DeleteConfirm({ name, extra, onConfirm, onDeleted }: DeleteConfirmProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // The wrapper finds the buttons to focus (Button doesn't forward refs).
  const wrapperRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) wrapperRef.current?.querySelector<HTMLButtonElement>("[data-cancel]")?.focus();
    else if (wasOpen.current) wrapperRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    wasOpen.current = open;
  }, [open]);

  if (!open) {
    return (
      <div ref={wrapperRef} className="contents">
        <Button variant="ghost" size="sm" aria-label={`Delete ${name}`} onClick={() => setOpen(true)}>
          Delete
        </Button>
      </div>
    );
  }

  const confirm = () =>
    startTransition(async () => {
      let result: ProfileResult;
      try {
        result = await onConfirm();
      } catch {
        result = { ok: false, code: "UNKNOWN" };
      }
      if (result.ok) onDeleted?.();
      else setError(profileMessage(result.code, { label: name }));
    });

  return (
    <div
      ref={wrapperRef}
      role="group"
      aria-label={`Confirm deleting ${name}`}
      className="flex basis-full flex-col gap-3 rounded-md bg-surface-2 p-4"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <p className="m-0 text-body text-fg-1">Delete {name}? This can&apos;t be undone.</p>
      {extra ? <p className="m-0 text-small text-fg-1">{extra}</p> : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <div className="flex flex-wrap gap-3">
        <Button data-cancel variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
        <Button variant="danger" size="sm" loading={pending} onClick={confirm}>
          Delete
        </Button>
      </div>
    </div>
  );
}
