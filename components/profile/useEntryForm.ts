"use client";

import { useActionState } from "react";
import type { EntryFormState } from "@/app/actions/profile";
import { profileMessage } from "@/lib/profile/messages";
import type { DraftValues } from "@/lib/profile/schemas";
import { useDraft } from "./useDraft";

// Shared wiring for the entry forms (experience, education, project, course):
// auto-saved draft (FR-012c) plus a Server Action that returns field errors.
// Same submit rules as ContactForm: pending typing is saved as a draft before
// the real save, so it survives a save that never completes.

type Options<V extends DraftValues> = {
  formKey: string;
  initial: V;
  saved: V;
  action: (prev: EntryFormState, formData: FormData) => Promise<EntryFormState>;
  /** Visible label per field name, for messages that name the field (SC-007). */
  labels: Record<string, string>;
  onSaved?: (id: string) => void;
};

export function useEntryForm<V extends DraftValues>({ formKey, initial, saved, action, labels, onSaved }: Options<V>) {
  const draft = useDraft<V>(formKey, initial, saved);
  const [state, formAction, pending] = useActionState<EntryFormState, FormData>(async (prev, formData) => {
    await draft.settle();
    let result: EntryFormState;
    try {
      result = await action(prev, formData);
    } catch {
      result = { ok: false, code: "UNKNOWN" };
    }
    if (result && !result.ok) draft.resume();
    if (result?.ok && result.data) onSaved?.(result.data.id);
    return result;
  }, null);

  const failure = state && !state.ok ? state : null;

  /** The message for a field, when the last save failed on it. */
  const errorFor = (field: string, label = labels[field] ?? "This field") =>
    failure?.field === field ? profileMessage(failure.code, { label, max: failure.max }) : undefined;

  /** A failure not tied to a visible field (NOT_FOUND, LIMIT_REACHED, UNKNOWN…). */
  const known = (field: string) => field in labels || field === "accomplishments" || field.startsWith("accomplishments.") || field.startsWith("skills");
  const formError =
    failure && (!failure.field || !known(failure.field)) ? profileMessage(failure.code, { label: "This entry" }) : undefined;

  return { draft, state, formAction, pending, failure, errorFor, formError };
}
