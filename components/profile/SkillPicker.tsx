"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { IconButton } from "@/components/ui/IconButton";
import { TextField } from "@/components/ui/TextField";

// Skills used on a project (FR-019i, US5-4, US5-5). Suggestions come from the
// user's skills list; a new name becomes a skill when the project is saved
// (the server matches names by key, research.md §R9). Chips are sent as
// hidden `skills` fields.

type SkillPickerProps = {
  values: string[];
  onChange: (names: string[]) => void;
  suggestions: string[];
  error?: string;
};

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

export function SkillPicker({ values, onChange, suggestions, error }: SkillPickerProps) {
  const [typed, setTyped] = useState("");
  const listId = useId();

  const add = () => {
    const name = typed.trim().replace(/\s+/g, " ");
    if (name === "") return;
    // Picking a suggestion keeps its spelling; repeats are ignored.
    const known = suggestions.find((s) => key(s) === key(name)) ?? name;
    if (!values.some((v) => key(v) === key(known))) onChange([...values, known]);
    setTyped("");
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <TextField
          label="Skills used"
          hint="Pick from your skills or type a new one"
          list={listId}
          value={typed}
          maxLength={100}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          className="flex-1"
        />
        <Button variant="secondary" onClick={add} className="mb-5">
          Add skill
        </Button>
      </div>
      <datalist id={listId}>
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {values.length > 0 ? (
        <ul aria-label="Skills on this project" className="m-0 flex list-none flex-wrap gap-2 p-0">
          {values.map((name) => (
            <li key={name} className="flex items-center gap-1 rounded-pill bg-surface-2 pl-3 text-small text-fg-1">
              {name}
              <input type="hidden" name="skills" value={name} />
              <IconButton label={`Remove ${name}`} icon={<X strokeWidth={1.75} />} size="sm" onClick={() => onChange(values.filter((v) => v !== name))} />
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
