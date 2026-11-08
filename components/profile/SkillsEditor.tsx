"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addSkill, deleteSkill, type EntryFormState, type FormState, updateSkill } from "@/app/actions/profile";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/TextField";
import { profileMessage } from "@/lib/profile/messages";
import { DeleteConfirm } from "./DeleteConfirm";
import { ReorderButtons } from "./ReorderButtons";

// The skills list (User Story 6, FR-019a, FR-019h). Skills save as soon as
// they are added, so there is no draft (research.md §R3). Each row can be
// renamed or recategorized in place, moved, or removed; removing one that
// projects use names those projects first (US6-3).

export type SkillRow = {
  id: string;
  name: string;
  category: string | null;
  projects: { id: string; name: string }[];
};

const labels: Record<string, string> = { name: "Skill", category: "Category" };

function messageFor(state: FormState | EntryFormState, field: string) {
  return state && !state.ok && state.field === field
    ? profileMessage(state.code, { label: labels[field], max: state.max })
    : undefined;
}

function formMessage(state: FormState | EntryFormState) {
  return state && !state.ok && !(state.field && state.field in labels) ? profileMessage(state.code, { label: "This skill" }) : undefined;
}

export function SkillsEditor({ skills }: { skills: SkillRow[] }) {
  return (
    <div className="flex flex-col gap-5">
      <AddSkill />
      {skills.length === 0 ? (
        <p className="m-0 text-body text-fg-2">Nothing added yet</p>
      ) : (
        <ul aria-label="Your skills" className="m-0 flex list-none flex-col gap-2 p-0">
          {skills.map((skill, index) => (
            <SkillItem key={skill.id} skill={skill} isFirst={index === 0} isLast={index === skills.length - 1} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AddSkill() {
  const formRef = useRef<HTMLFormElement>(null);
  // Controlled, so a refused add keeps what was typed (React resets
  // uncontrolled fields after every form action).
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [state, action, pending] = useActionState<EntryFormState, FormData>(async (prev, formData) => {
    let result: EntryFormState;
    try {
      result = await addSkill(prev, formData);
    } catch {
      result = { ok: false, code: "UNKNOWN" };
    }
    if (result?.ok) {
      setName("");
      setCategory("");
    }
    return result;
  }, null);

  // Ready for the next skill.
  useEffect(() => {
    if (state?.ok) formRef.current?.querySelector<HTMLInputElement>("input[name=name]")?.focus();
  }, [state]);

  return (
    <form ref={formRef} action={action} noValidate aria-label="Add a skill" className="flex max-w-form flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          name="name"
          label="Skill"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          error={messageFor(state, "name")}
        />
        <TextField
          name="category"
          label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          maxLength={50}
          hint="Optional, for example Languages"
          error={messageFor(state, "category")}
        />
      </div>
      {formMessage(state) ? <FormMessage tone="error">{formMessage(state)}</FormMessage> : null}
      <div>
        <Button type="submit" variant="secondary" loading={pending}>
          Add skill
        </Button>
      </div>
    </form>
  );
}

function SkillItem({ skill, isFirst, isLast }: { skill: SkillRow; isFirst: boolean; isLast: boolean }) {
  const [editing, setEditing] = useState(false);
  const used = skill.projects.map((p) => p.name).join(", ");

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md bg-surface-1 px-4 py-2">
      {editing ? (
        <EditSkill skill={skill} onDone={() => setEditing(false)} />
      ) : (
        <>
          <span className="flex-1 text-body text-fg-1">
            {skill.name}
            {skill.category ? <span className="text-small text-fg-2"> · {skill.category}</span> : null}
          </span>
          <ReorderButtons kind="skill" id={skill.id} name={skill.name} isFirst={isFirst} isLast={isLast} />
          <Button variant="ghost" size="sm" aria-label={`Edit ${skill.name}`} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <DeleteConfirm
            name={skill.name}
            extra={used ? `Used on: ${used}. It will be removed from them.` : undefined}
            onConfirm={() => deleteSkill(skill.id, true)}
          />
        </>
      )}
    </li>
  );
}

function EditSkill({ skill, onDone }: { skill: SkillRow; onDone: () => void }) {
  const [name, setName] = useState(skill.name);
  const [category, setCategory] = useState(skill.category ?? "");
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    let result: FormState;
    try {
      result = await updateSkill(skill.id, prev, formData);
    } catch {
      result = { ok: false, code: "UNKNOWN" };
    }
    if (result?.ok) onDone();
    return result;
  }, null);

  return (
    <form action={action} noValidate aria-label={`Edit ${skill.name}`} className="flex flex-1 flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          name="name"
          label="Skill"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          error={messageFor(state, "name")}
          autoFocus
        />
        <TextField
          name="category"
          label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          maxLength={50}
          error={messageFor(state, "category")}
        />
      </div>
      {formMessage(state) ? <FormMessage tone="error">{formMessage(state)}</FormMessage> : null}
      <div className="flex gap-3">
        <Button type="submit" size="sm" loading={pending}>
          Save
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
