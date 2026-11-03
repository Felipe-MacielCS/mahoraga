"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { IconButton } from "@/components/ui/IconButton";
import { TextArea } from "@/components/ui/TextArea";

// The bullets of an experience or project entry (FR-017, FR-019). Each row
// carries its saved ID in a hidden field, so an edit keeps the ID (research.md
// §R2). Errors arrive per row as "accomplishments.<i>.text".

type AccomplishmentsFieldProps = {
  ids: string[];
  texts: string[];
  onChange: (ids: string[], texts: string[]) => void;
  /** The message for row `index`, if any. */
  rowError: (index: number) => string | undefined;
  /** A message for the list as a whole (ACCOMPLISHMENT_REQUIRED, LIMIT_REACHED). */
  error?: string;
};

export function AccomplishmentsField({ ids, texts, onChange, rowError, error }: AccomplishmentsFieldProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const added = useRef(false);

  // A new row gets focus.
  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    const fields = listRef.current?.querySelectorAll("textarea");
    fields?.[fields.length - 1]?.focus();
  }, [texts.length]);

  const update = (index: number, value: string) => onChange(ids, texts.map((t, i) => (i === index ? value : t)));
  const remove = (index: number) =>
    onChange(
      ids.filter((_, i) => i !== index),
      texts.filter((_, i) => i !== index),
    );
  const add = () => {
    added.current = true;
    onChange([...ids, ""], [...texts, ""]);
  };

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
      <legend className="mb-2 p-0 text-label text-fg-1">Accomplishments</legend>
      <p className="m-0 text-small text-fg-2">What you did or achieved, one per line. At least one.</p>
      <ol ref={listRef} className="m-0 flex list-none flex-col gap-3 p-0">
        {texts.map((value, index) => (
          <li key={index} className="flex items-start gap-2">
            <input type="hidden" name="accomplishmentId" value={ids[index] ?? ""} />
            <TextArea
              name="accomplishmentText"
              label={`Accomplishment ${index + 1}`}
              value={value}
              rows={2}
              maxLength={500}
              onChange={(event) => update(index, event.target.value)}
              error={rowError(index)}
              className="flex-1"
            />
            {texts.length > 1 ? (
              <IconButton
                label={`Remove accomplishment ${index + 1}`}
                icon={<X strokeWidth={1.75} />}
                size="sm"
                className="mt-6"
                onClick={() => remove(index)}
              />
            ) : null}
          </li>
        ))}
      </ol>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <div>
        <Button variant="secondary" size="sm" icon={<Plus strokeWidth={1.75} />} onClick={add}>
          Add accomplishment
        </Button>
      </div>
    </fieldset>
  );
}
