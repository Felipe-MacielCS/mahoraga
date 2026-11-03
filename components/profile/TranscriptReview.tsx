"use client";

import { X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { confirmImportedCourses } from "@/app/actions/profile";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormMessage } from "@/components/ui/FormMessage";
import { IconButton } from "@/components/ui/IconButton";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { cn } from "@/lib/cn";
import { profileMessage, transcriptImportMessage } from "@/lib/profile/messages";
import type { ImportPreview } from "@/lib/profile/schemas";
import { gradeOptions } from "./CourseForm";

// Upload a transcript PDF for one school, review what was read, then add the
// ticked rows (US7-3 to US7-6, contracts/transcript-import.md). Nothing is
// saved until "Add N courses"; Cancel discards the preview (FR-019d).

type Row = {
  key: number;
  include: boolean;
  code: string;
  title: string;
  term: string;
  grade: string;
  credits: string;
  /** Why the row is highlighted, if it is. */
  note: string | null;
};

let nextKey = 0;

function toRows(preview: ImportPreview): Row[] {
  return preview.courses.map((course) => {
    const notes = [
      course.term === null ? "Add the term." : null,
      course.gradeUnrecognized ? "The grade wasn't one we accept; choose one or leave it empty." : null,
      course.duplicate ? "Already on this transcript." : null,
    ].filter(Boolean);
    return {
      key: nextKey++,
      include: !course.duplicate,
      code: course.code ?? "",
      title: course.title,
      term: course.term ?? "",
      grade: course.grade ?? "",
      credits: course.credits === null ? "" : String(course.credits),
      note: notes.length > 0 ? notes.join(" ") : null,
    };
  });
}

const fieldLabels: Record<string, string> = { code: "Code", title: "Title", term: "Term", grade: "Grade", credits: "Credits" };

export function TranscriptReview({ educationId, school }: { educationId: string; school: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [rowError, setRowError] = useState<{ index: number; field: string; message: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const [saving, startSaving] = useTransition();

  const upload = async (file: File) => {
    setReading(true);
    setUploadError(null);
    setAdded(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("educationId", educationId);
      const response = await fetch("/api/profile/transcript", { method: "POST", body });
      const json = await response.json().catch(() => ({ code: "UNKNOWN" }));
      if (response.ok) setRows(toRows(json as ImportPreview));
      else setUploadError(transcriptImportMessage(String(json.code)));
    } catch {
      setUploadError(transcriptImportMessage("UNKNOWN"));
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const update = (key: number, patch: Partial<Row>) => setRows((current) => current?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);

  const ticked = rows?.filter((r) => r.include) ?? [];

  const confirm = () =>
    startSaving(async () => {
      setRowError(null);
      setFormError(null);
      const courses = ticked.map(({ code, title, term, grade, credits }) => ({ code, title, term, grade, credits }));
      let result;
      try {
        result = await confirmImportedCourses(educationId, courses);
      } catch {
        result = { ok: false as const, code: "UNKNOWN" as const };
      }
      if (result.ok) {
        setAdded(ticked.length);
        setRows(null);
        return;
      }
      const match = /^courses\.(\d+)\.(\w+)$/.exec(result.field ?? "");
      if (match) {
        const index = rows!.indexOf(ticked[Number(match[1])]);
        const field = match[2];
        setRowError({ index, field, message: profileMessage(result.code, { label: fieldLabels[field] ?? "This field", max: result.max }) });
      } else {
        setFormError(profileMessage(result.code, { label: "This transcript" }));
      }
    });

  if (rows) {
    return (
      <section aria-label={`Review courses from ${school}`} className="flex flex-col gap-4">
        <p className="m-0 text-body text-fg-1">
          Check what was read. Edit anything that&apos;s wrong, untick rows you don&apos;t want, then add them.
        </p>
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map((row, index) => {
            const errorFor = (field: string) => (rowError?.index === index && rowError.field === field ? rowError.message : undefined);
            return (
              <li
                key={row.key}
                aria-label={`Row ${index + 1}`}
                className={cn("flex flex-col gap-3 rounded-md p-4", row.note ? "bg-surface-2" : "bg-surface-1")}
              >
                <div className="flex items-center justify-between gap-3">
                  <Checkbox
                    label={`Include row ${index + 1}`}
                    checked={row.include}
                    onChange={(event) => update(row.key, { include: event.target.checked })}
                  />
                  <IconButton
                    label={`Remove row ${index + 1}`}
                    icon={<X strokeWidth={1.75} />}
                    size="sm"
                    onClick={() => setRows((current) => current?.filter((r) => r.key !== row.key) ?? null)}
                  />
                </div>
                {row.note ? <p className="m-0 text-small text-fg-1">{row.note}</p> : null}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField label={`Code, row ${index + 1}`} value={row.code} maxLength={20} error={errorFor("code")} onChange={(e) => update(row.key, { code: e.target.value })} />
                  <TextField label={`Title, row ${index + 1}`} value={row.title} maxLength={200} error={errorFor("title")} onChange={(e) => update(row.key, { title: e.target.value })} />
                  <TextField label={`Term, row ${index + 1}`} value={row.term} maxLength={50} error={errorFor("term")} onChange={(e) => update(row.key, { term: e.target.value })} />
                  <Select
                    label={`Grade, row ${index + 1}`}
                    options={gradeOptions}
                    value={row.grade}
                    error={errorFor("grade")}
                    onChange={(e) => update(row.key, { grade: e.target.value })}
                  />
                  <TextField label={`Credits, row ${index + 1}`} value={row.credits} maxLength={5} inputMode="decimal" error={errorFor("credits")} onChange={(e) => update(row.key, { credits: e.target.value })} />
                </div>
              </li>
            );
          })}
        </ol>
        {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
        <div className="flex flex-wrap gap-3">
          <Button onClick={confirm} loading={saving} disabled={ticked.length === 0}>
            {`Add ${ticked.length} ${ticked.length === 1 ? "course" : "courses"}`}
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              setRows((current) => [
                ...(current ?? []),
                { key: nextKey++, include: true, code: "", title: "", term: "", grade: "", credits: "", note: null },
              ])
            }
            disabled={saving}
          >
            Add a row
          </Button>
          <Button variant="ghost" onClick={() => setRows(null)} disabled={saving}>
            Cancel
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-2 text-label text-fg-1">
        Upload a transcript PDF for {school}
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          disabled={reading}
          className="text-small text-fg-1"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
        />
      </label>
      <p className="m-0 text-small text-fg-2">Up to 4 MB. Nothing is saved until you review the courses.</p>
      {reading ? (
        <div className="flex items-center gap-3">
          <WheelLoader size={24} label="Reading your transcript" />
          <span role="status" className="text-small text-fg-1">
            Reading your transcript…
          </span>
        </div>
      ) : null}
      {uploadError ? <FormMessage tone="error">{uploadError}</FormMessage> : null}
      {added !== null ? <FormMessage tone="info">{`Added ${added} ${added === 1 ? "course" : "courses"}.`}</FormMessage> : null}
    </div>
  );
}
