"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import type { DraftStatus as Status } from "./useDraft";
import { DraftStatus } from "./DraftStatus";

// What every entry form shares: the hidden ID, the Save / Discard row with the
// draft status, the form-level message, and what happens after a save.
//
// - "inline" (a setup step's new-entry form): the form clears for the next entry.
// - "page" (/profile/<kind>/<id>): a new entry's page moves to its own URL,
//   so the ID stays visible and permanent (US3-5); an edit shows "Saved".

export type EntryFormMode = "inline" | "page";

/** Remounts the form with blank values after each save in inline mode. */
export function useResettable<V>(initial: V, blank: V) {
  const [round, setRound] = useState(0);
  return {
    key: round,
    initial: round === 0 ? initial : blank,
    saved: blank,
    added: round > 0,
    reset: () => setRound((r) => r + 1),
  };
}

/** The onSaved handler for a form, by mode. */
export function useAfterSave(kind: string, mode: EntryFormMode, entryId: string | undefined, reset?: () => void) {
  const router = useRouter();
  return (id: string) => {
    if (mode === "inline") reset?.();
    else if (!entryId) router.replace(`/profile/${kind}/${id}`);
  };
}

type FrameProps = {
  action: (formData: FormData) => void;
  entryId?: string;
  children: ReactNode;
  pending: boolean;
  formError?: string;
  /** Show "Saved." after a successful save of an existing entry. */
  savedOk: boolean;
  added?: boolean;
  addedText?: string;
  status: Status;
  differsFromSaved: boolean;
  onDiscard: () => void;
  submitLabel?: string;
  label: string;
};

export function EntryFormFrame({
  action,
  entryId,
  children,
  pending,
  formError,
  savedOk,
  added,
  addedText = "Added. You can add another.",
  status,
  differsFromSaved,
  onDiscard,
  submitLabel = "Save",
  label,
}: FrameProps) {
  return (
    <form action={action} noValidate aria-label={label} className="flex max-w-form flex-col gap-5">
      {entryId ? <input type="hidden" name="id" value={entryId} /> : null}
      {children}
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      {savedOk && entryId ? <FormMessage tone="info">Saved.</FormMessage> : null}
      {added && !formError ? <FormMessage tone="info">{addedText}</FormMessage> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {submitLabel}
        </Button>
        {/* Spec edge case "Draft and saved entry differ". */}
        {differsFromSaved ? (
          <Button variant="ghost" onClick={onDiscard} disabled={pending}>
            Discard changes
          </Button>
        ) : null}
        <DraftStatus status={status} />
      </div>
    </form>
  );
}

/** Two month inputs side by side. */
export function MonthPair({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>;
}
