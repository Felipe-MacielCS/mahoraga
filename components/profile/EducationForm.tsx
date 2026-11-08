"use client";

import { saveEducation } from "@/app/actions/profile";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { GPA_SCALES } from "@/lib/profile/constants";
import { type EntryFormMode, EntryFormFrame, MonthPair, useAfterSave, useResettable } from "./EntryFormFrame";
import { type EducationValues, educationValues } from "./entry-values";
import { useEntryForm } from "./useEntryForm";

// An education entry (User Story 4, FR-018, FR-018a): school, credential,
// optional field, months (a future graduation month means expected), an
// optional GPA with its scale, and honors.

const labels: Record<string, string> = {
  school: "School",
  credential: "Degree or credential",
  fieldOfStudy: "Field of study",
  startMonth: "Start month",
  endMonth: "Graduation month",
  gpa: "GPA",
  gpaScale: "GPA scale",
  honors: "Honors",
};

const scaleOptions = [
  { value: "", label: "Choose a scale" },
  ...GPA_SCALES.map((scale) => ({ value: scale.toFixed(1), label: `out of ${scale.toFixed(1)}` })),
];

type EducationFormProps = {
  entryId?: string;
  initial: EducationValues;
  saved: EducationValues;
  mode: EntryFormMode;
};

export function EducationForm(props: EducationFormProps) {
  const resettable = useResettable(props.initial, educationValues(null));
  if (props.mode === "page") return <EducationFields {...props} />;
  return (
    <EducationFields
      key={resettable.key}
      {...props}
      initial={resettable.initial}
      saved={resettable.saved}
      added={resettable.added}
      reset={resettable.reset}
    />
  );
}

function EducationFields({ entryId, initial, saved, mode, added, reset }: EducationFormProps & { added?: boolean; reset?: () => void }) {
  const onSaved = useAfterSave("education", mode, entryId, reset);
  const form = useEntryForm<EducationValues>({
    formKey: entryId ? `education:${entryId}` : "education:new",
    initial,
    saved,
    action: saveEducation,
    labels,
    onSaved,
  });
  const { values, setField } = form.draft;

  const field = (name: keyof EducationValues) => ({
    name,
    label: labels[name],
    value: values[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setField(name, event.target.value),
    error: form.errorFor(name),
  });

  return (
    <EntryFormFrame
      action={form.formAction}
      entryId={entryId}
      label={entryId ? "Edit education" : "New education"}
      pending={form.pending}
      formError={form.formError}
      savedOk={!!form.state?.ok}
      added={added}
      status={form.draft.status}
      differsFromSaved={form.draft.differsFromSaved}
      onDiscard={() => void form.draft.discard()}
    >
      <TextField {...field("school")} maxLength={200} />
      <TextField {...field("credential")} maxLength={200} hint="For example B.S. or High school diploma" />
      <TextField {...field("fieldOfStudy")} maxLength={200} hint="Optional" />
      <MonthPair>
        <TextField {...field("startMonth")} type="month" placeholder="YYYY-MM" hint="Optional" />
        <TextField {...field("endMonth")} type="month" placeholder="YYYY-MM" hint="Use a future month for expected graduation" />
      </MonthPair>
      <MonthPair>
        <TextField {...field("gpa")} inputMode="decimal" maxLength={5} hint="Optional, as on your transcript" />
        <Select
          name="gpaScale"
          label={labels.gpaScale}
          options={scaleOptions}
          value={values.gpaScale}
          onChange={(event) => setField("gpaScale", event.target.value)}
          error={form.errorFor("gpaScale")}
        />
      </MonthPair>
      <TextField {...field("honors")} maxLength={200} hint="Optional" />
    </EntryFormFrame>
  );
}
