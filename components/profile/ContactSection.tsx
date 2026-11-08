"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { contactLabels, ContactForm, type ContactValues } from "./ContactForm";

// The Contact section of /profile (US2-5, US2-6): the saved values, with an
// Edit control that opens the contact form in place. It opens already when a
// draft is waiting, so the user's unsaved typing is never hidden (FR-012c).

type ContactSectionProps = {
  saved: ContactValues;
  /** The draft laid over the saved values, or the saved values. */
  initial: ContactValues;
  hasProfile: boolean;
  hasDraft: boolean;
};

const shown: (keyof ContactValues)[] = [
  "fullName",
  "preferredName",
  "contactEmail",
  "phone",
  "linkedinUrl",
  "githubUrl",
  "websiteUrl",
];

export function ContactSection({ saved, initial, hasProfile, hasDraft }: ContactSectionProps) {
  const [editing, setEditing] = useState(hasDraft);

  if (editing) {
    return (
      <ContactForm
        initial={initial}
        saved={saved}
        inSetup={false}
        onSaved={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }

  const filled = shown.filter((key) => saved[key].trim() !== "");
  return (
    <div className="flex flex-col gap-4">
      {hasProfile ? (
        <dl className="m-0 flex flex-col gap-3">
          {filled.map((key) => (
            <div key={key} className="flex flex-col gap-1">
              <dt className="text-small text-fg-2">{contactLabels[key]}</dt>
              <dd className="m-0 break-words text-body text-fg-1">{saved[key]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="m-0 text-body text-fg-2">Nothing added yet</p>
      )}
      <div>
        <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
          {hasProfile ? "Edit" : "Add"}
        </Button>
      </div>
    </div>
  );
}
