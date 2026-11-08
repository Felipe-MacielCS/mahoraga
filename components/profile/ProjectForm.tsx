"use client";

import { saveProject } from "@/app/actions/profile";
import { TextField } from "@/components/ui/TextField";
import { AccomplishmentsField } from "./AccomplishmentsField";
import { type EntryFormMode, EntryFormFrame, MonthPair, useAfterSave, useResettable } from "./EntryFormFrame";
import { type ProjectValues, projectValues } from "./entry-values";
import { SkillPicker } from "./SkillPicker";
import { useEntryForm } from "./useEntryForm";

// A project (User Story 5, FR-019, FR-019i): name, role, optional months and
// link, the skills used, and accomplishments.

const labels: Record<string, string> = {
  name: "Project name",
  role: "Your role",
  startMonth: "Start month",
  endMonth: "End month",
  url: "Link",
};

type ProjectFormProps = {
  entryId?: string;
  initial: ProjectValues;
  saved: ProjectValues;
  mode: EntryFormMode;
  /** The user's skill names, for suggestions. */
  skillNames: string[];
};

export function ProjectForm(props: ProjectFormProps) {
  const resettable = useResettable(props.initial, projectValues(null));
  if (props.mode === "page") return <ProjectFields {...props} />;
  return (
    <ProjectFields
      key={resettable.key}
      {...props}
      initial={resettable.initial}
      saved={resettable.saved}
      added={resettable.added}
      reset={resettable.reset}
    />
  );
}

function ProjectFields({
  entryId,
  initial,
  saved,
  mode,
  skillNames,
  added,
  reset,
}: ProjectFormProps & { added?: boolean; reset?: () => void }) {
  const onSaved = useAfterSave("project", mode, entryId, reset);
  const form = useEntryForm<ProjectValues>({
    formKey: entryId ? `project:${entryId}` : "project:new",
    initial,
    saved,
    action: saveProject,
    labels,
    onSaved,
  });
  const { values, setField, setValues } = form.draft;

  const field = (name: "name" | "role" | "startMonth" | "endMonth" | "url") => ({
    name,
    label: labels[name],
    value: values[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setField(name, event.target.value),
    error: form.errorFor(name),
  });

  const skillError =
    form.failure?.field?.startsWith("skills") === true ? form.errorFor(form.failure.field, "A skill name") : undefined;

  return (
    <EntryFormFrame
      action={form.formAction}
      entryId={entryId}
      label={entryId ? "Edit project" : "New project"}
      pending={form.pending}
      formError={form.formError}
      savedOk={!!form.state?.ok}
      added={added}
      status={form.draft.status}
      differsFromSaved={form.draft.differsFromSaved}
      onDiscard={() => void form.draft.discard()}
    >
      <TextField {...field("name")} maxLength={200} />
      <TextField {...field("role")} maxLength={200} hint="Optional" />
      <MonthPair>
        <TextField {...field("startMonth")} type="month" placeholder="YYYY-MM" hint="Optional" />
        <TextField {...field("endMonth")} type="month" placeholder="YYYY-MM" hint="Optional" />
      </MonthPair>
      <TextField {...field("url")} type="url" inputMode="url" placeholder="example.com" hint="Optional" />
      <SkillPicker
        values={values.skills}
        onChange={(names) => setField("skills", names)}
        suggestions={skillNames}
        error={skillError}
      />
      <AccomplishmentsField
        ids={values.accomplishmentIds}
        texts={values.accomplishmentTexts}
        onChange={(ids, texts) => setValues((current) => ({ ...current, accomplishmentIds: ids, accomplishmentTexts: texts }))}
        rowError={(index) => form.errorFor(`accomplishments.${index}.text`, `Accomplishment ${index + 1}`)}
        error={form.errorFor("accomplishments", "Accomplishments")}
      />
    </EntryFormFrame>
  );
}
