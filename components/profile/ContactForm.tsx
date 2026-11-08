"use client";

import { useActionState } from "react";
import { type FormState, saveContact } from "@/app/actions/profile";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/TextField";
import { profileMessage } from "@/lib/profile/messages";
import { DraftStatus } from "./DraftStatus";
import { useDraft } from "./useDraft";

// Contact details (User Story 1, contracts/routes.md). Used on /setup/contact
// (submit "Next") and on /profile (submit "Save"). Typing is auto-saved as a
// draft; the field checks run only on submit (FR-012c).

export type ContactValues = {
  fullName: string;
  preferredName: string;
  contactEmail: string;
  phone: string;
  linkedinUrl: string;
  githubUrl: string;
  websiteUrl: string;
};

export const contactLabels: Record<keyof ContactValues, string> = {
  fullName: "Full name",
  preferredName: "Preferred name",
  contactEmail: "Contact email",
  phone: "Phone",
  linkedinUrl: "LinkedIn",
  githubUrl: "GitHub",
  websiteUrl: "Portfolio or website",
};

type ContactFormProps = {
  /** What to show: the draft if there is one, else the saved values. */
  initial: ContactValues;
  /** The saved values, restored by "Discard changes". */
  saved: ContactValues;
  inSetup: boolean;
  /** Profile page: called after a successful save (the page then shows the saved values). */
  onSaved?: () => void;
  /** Profile page: closes the form. Any draft is kept and restored next time. */
  onCancel?: () => void;
};

const labels = contactLabels;

export function ContactForm({ initial, saved, inSetup, onSaved, onCancel }: ContactFormProps) {
  const draft = useDraft<ContactValues>("contact", initial, saved);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    await draft.settle();
    let result: FormState;
    try {
      result = await saveContact(prev, formData);
    } catch {
      // The request never completed (e.g. connection lost). The draft was
      // saved by settle(), so the typing is kept (spec Edge Case "Save fails").
      result = { ok: false, code: "UNKNOWN" };
    }
    if (result && !result.ok) draft.resume();
    if (result?.ok) onSaved?.();
    return result;
  }, null);

  const errorFor = (name: keyof ContactValues) =>
    state && !state.ok && state.field === name ? profileMessage(state.code, { label: labels[name], max: state.max }) : undefined;
  const formError = state && !state.ok && !state.field ? profileMessage(state.code, { label: "This form" }) : undefined;

  const preferred = draft.values.preferredName.trim();

  const fieldProps = (name: keyof ContactValues) => ({
    name,
    label: labels[name],
    value: draft.values[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => draft.setField(name, event.target.value),
    error: errorFor(name),
  });

  return (
    <form action={action} noValidate className="flex max-w-form flex-col gap-5">
      <input type="hidden" name="inSetup" value={inSetup ? "1" : "0"} />
      <TextField {...fieldProps("fullName")} autoComplete="name" />
      <TextField
        {...fieldProps("preferredName")}
        autoComplete="nickname"
        hint={preferred ? `Shown on resumes as ${preferred}` : "Shown on resumes instead of your full name"}
      />
      <TextField
        {...fieldProps("contactEmail")}
        type="email"
        autoComplete="email"
        hint="Shown on resumes. Your sign-in email doesn't change."
      />
      <TextField {...fieldProps("phone")} type="tel" autoComplete="tel" placeholder="(555) 123-4567" />
      <TextField {...fieldProps("linkedinUrl")} type="url" inputMode="url" placeholder="linkedin.com/in/your-name" />
      <TextField {...fieldProps("githubUrl")} type="url" inputMode="url" placeholder="github.com/your-name" />
      <TextField {...fieldProps("websiteUrl")} type="url" inputMode="url" autoComplete="url" placeholder="example.com" />

      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      {state?.ok && !inSetup ? <FormMessage tone="info">Contact details saved.</FormMessage> : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {inSetup ? "Next" : "Save"}
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : null}
        {/* Spec edge case "Draft and saved entry differ". */}
        {draft.differsFromSaved ? (
          <Button variant="ghost" onClick={() => void draft.discard()}>
            Discard changes
          </Button>
        ) : null}
        <DraftStatus status={draft.status} />
      </div>
    </form>
  );
}
