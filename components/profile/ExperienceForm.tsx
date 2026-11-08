"use client";

import { saveExperience } from "@/app/actions/profile";
import { Checkbox } from "@/components/ui/Checkbox";
import { TextField } from "@/components/ui/TextField";
import { AccomplishmentsField } from "./AccomplishmentsField";
import { type EntryFormMode, EntryFormFrame, MonthPair, useAfterSave, useResettable } from "./EntryFormFrame";
import { type ExperienceValues, experienceValues } from "./entry-values";
import { useEntryForm } from "./useEntryForm";

// An experience entry (User Story 3, FR-017): title, organization, an optional
// kind of role, start and end month (or current), and accomplishments.

const labels: Record<string, string> = {
  title: "Title",
  organization: "Organization",
  roleType: "Kind of role",
  startMonth: "Start month",
  endMonth: "End month",
};

type ExperienceFormProps = {
  entryId?: string;
  initial: ExperienceValues;
  saved: ExperienceValues;
  mode: EntryFormMode;
};

export function ExperienceForm(props: ExperienceFormProps) {
  const resettable = useResettable(props.initial, experienceValues(null));
  if (props.mode === "page") return <ExperienceFields {...props} />;
  return (
    <ExperienceFields
      key={resettable.key}
      {...props}
      initial={resettable.initial}
      saved={resettable.saved}
      added={resettable.added}
      reset={resettable.reset}
    />
  );
}

function ExperienceFields({
  entryId,
  initial,
  saved,
  mode,
  added,
  reset,
}: ExperienceFormProps & { added?: boolean; reset?: () => void }) {
  const onSaved = useAfterSave("experience", mode, entryId, reset);
  const form = useEntryForm<ExperienceValues>({
    formKey: entryId ? `experience:${entryId}` : "experience:new",
    initial,
    saved,
    action: saveExperience,
    labels,
    onSaved,
  });
  const { values, setField, setValues } = form.draft;

  const field = (name: keyof typeof labels & keyof ExperienceValues) => ({
    name,
    label: labels[name],
    value: values[name] as string,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setField(name, event.target.value),
    error: form.errorFor(name),
  });

  return (
    <EntryFormFrame
      action={form.formAction}
      entryId={entryId}
      label={entryId ? "Edit experience" : "New experience"}
      pending={form.pending}
      formError={form.formError}
      savedOk={!!form.state?.ok}
      added={added}
      status={form.draft.status}
      differsFromSaved={form.draft.differsFromSaved}
      onDiscard={() => void form.draft.discard()}
    >
      <TextField {...field("title")} maxLength={200} autoComplete="organization-title" />
      <TextField {...field("organization")} maxLength={200} autoComplete="organization" />
      <TextField {...field("roleType")} maxLength={50} hint="Optional. For example Internship or Volunteer" />
      <Checkbox
        name="isCurrent"
        label="I currently work here"
        checked={values.isCurrent}
        onChange={(event) => setField("isCurrent", event.target.checked)}
      />
      <MonthPair>
        <TextField {...field("startMonth")} type="month" placeholder="YYYY-MM" />
        {values.isCurrent ? null : <TextField {...field("endMonth")} type="month" placeholder="YYYY-MM" />}
      </MonthPair>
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
