"use client";

import { saveCourse } from "@/app/actions/profile";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { GRADES } from "@/lib/profile/constants";
import { type EntryFormMode, EntryFormFrame, useAfterSave, useResettable } from "./EntryFormFrame";
import { type CourseValues, courseValues } from "./entry-values";
import { useEntryForm } from "./useEntryForm";

// One transcript course entered by hand (User Story 7, FR-019b): its school,
// code, title, term, grade (none = in progress) and credits.

const labels: Record<string, string> = {
  educationId: "School",
  code: "Course code",
  title: "Course title",
  term: "Term",
  grade: "Grade",
  credits: "Credits",
};

export const gradeOptions = [{ value: "", label: "No grade yet (in progress)" }, ...GRADES.map((g) => ({ value: g, label: g }))];

type CourseFormProps = {
  entryId?: string;
  initial: CourseValues;
  saved: CourseValues;
  mode: EntryFormMode;
  schools: { id: string; name: string }[];
};

export function CourseForm(props: CourseFormProps) {
  const resettable = useResettable(props.initial, courseValues(null, props.initial.educationId));
  if (props.mode === "page") return <CourseFields {...props} />;
  return (
    <CourseFields
      key={resettable.key}
      {...props}
      initial={resettable.initial}
      saved={resettable.saved}
      added={resettable.added}
      reset={resettable.reset}
    />
  );
}

function CourseFields({
  entryId,
  initial,
  saved,
  mode,
  schools,
  added,
  reset,
}: CourseFormProps & { added?: boolean; reset?: () => void }) {
  const onSaved = useAfterSave("course", mode, entryId, reset);
  const form = useEntryForm<CourseValues>({
    formKey: entryId ? `course:${entryId}` : "course:new",
    initial,
    saved,
    action: saveCourse,
    labels,
    onSaved,
  });
  const { values, setField } = form.draft;

  const field = (name: "code" | "title" | "term" | "credits") => ({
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
      label={entryId ? "Edit course" : "New course"}
      pending={form.pending}
      formError={form.formError}
      savedOk={!!form.state?.ok}
      added={added}
      addedText="Course added."
      status={form.draft.status}
      differsFromSaved={form.draft.differsFromSaved}
      onDiscard={() => void form.draft.discard()}
    >
      {schools.length > 1 ? (
        <Select
          name="educationId"
          label={labels.educationId}
          options={schools.map((s) => ({ value: s.id, label: s.name }))}
          value={values.educationId}
          onChange={(event) => setField("educationId", event.target.value)}
          error={form.errorFor("educationId")}
        />
      ) : (
        <input type="hidden" name="educationId" value={values.educationId} />
      )}
      <TextField {...field("code")} maxLength={20} hint="Optional, for example CS 1010" />
      <TextField {...field("title")} maxLength={200} />
      <TextField {...field("term")} maxLength={50} hint="For example Fall 2025" />
      <Select
        name="grade"
        label={labels.grade}
        options={gradeOptions}
        value={values.grade}
        onChange={(event) => setField("grade", event.target.value)}
        error={form.errorFor("grade")}
      />
      <TextField {...field("credits")} inputMode="decimal" maxLength={5} hint="Optional" />
    </EntryFormFrame>
  );
}
