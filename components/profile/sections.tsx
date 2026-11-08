import Link from "next/link";
import type { EducationEntry, ExperienceEntry, ProjectEntry } from "@/db/queries/entries";
import type { Skill } from "@/db/queries/skills";
import type { Course } from "@/db/queries/transcript";
import { buttonClasses } from "@/components/ui/Button";
import type { DraftValues } from "@/lib/profile/schemas";
import { formatCredits, formatGpa, formatMonth, isFutureMonth, monthRange } from "@/lib/profile/format";
import { CourseForm } from "./CourseForm";
import { EducationForm } from "./EducationForm";
import { type EntryItem, EntryList } from "./EntryList";
import { ExperienceForm } from "./ExperienceForm";
import {
  courseValues,
  educationValues,
  experienceValues,
  mergeDraft,
  projectValues,
} from "./entry-values";
import { ProjectForm } from "./ProjectForm";
import { SkillsEditor } from "./SkillsEditor";
import { TranscriptReview } from "./TranscriptReview";

// The content of each profile section, shared by the setup steps and /profile
// (contracts/routes.md). In setup, a section lists what is saved and offers an
// inline form for a new entry; on /profile it lists them with an "Add" link to
// the entry's own page.

export type SectionMode = "setup" | "profile";

// ---------------------------------------------------------------------------
// List items
// ---------------------------------------------------------------------------

export function experienceItems(entries: ExperienceEntry[]): EntryItem[] {
  return entries.map((entry) => ({
    id: entry.id,
    title: entry.title,
    secondary: [entry.organization, entry.roleType, monthRange(entry.startMonth, entry.endMonth, entry.isCurrent)]
      .filter(Boolean)
      .join(" · "),
    bullets: entry.accomplishments.map((a) => a.text),
  }));
}

/** "Expected May 2027", "May 2023", or "In progress" when no graduation month. */
function graduation(entry: EducationEntry): string {
  if (!entry.endMonth) return "In progress";
  return isFutureMonth(entry.endMonth) ? `Expected ${formatMonth(entry.endMonth)}` : formatMonth(entry.endMonth);
}

export function educationItems(entries: EducationEntry[], courseCounts: Map<string, number>): EntryItem[] {
  return entries.map((entry) => {
    const courses = courseCounts.get(entry.id) ?? 0;
    return {
      id: entry.id,
      title: entry.school,
      secondary: [
        [entry.credential, entry.fieldOfStudy].filter(Boolean).join(" "),
        graduation(entry),
        entry.gpa !== null && entry.gpaScale !== null ? `GPA ${formatGpa(entry.gpa, entry.gpaScale)}` : null,
        entry.honors,
      ]
        .filter(Boolean)
        .join(" · "),
      // FR-015: say what else goes.
      deleteExtra: courses > 0 ? `Its ${courses} ${courses === 1 ? "course" : "courses"} will also be deleted.` : undefined,
    };
  });
}

export function projectItems(entries: ProjectEntry[]): EntryItem[] {
  return entries.map((entry) => ({
    id: entry.id,
    title: entry.name,
    secondary: [entry.role, monthRange(entry.startMonth, entry.endMonth)].filter(Boolean).join(" · ") || undefined,
    link: entry.url ?? undefined,
    bullets: entry.accomplishments.map((a) => a.text),
    chips: entry.skills,
  }));
}

export function courseItems(courses: Course[]): EntryItem[] {
  return courses.map((course) => ({
    id: course.id,
    title: [course.code, course.title].filter(Boolean).join(" "),
    secondary: [
      course.term,
      course.grade ?? "In progress",
      course.credits !== null ? `${formatCredits(course.credits)} credits` : null,
    ]
      .filter(Boolean)
      .join(" · "),
  }));
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

function AddLink({ href, children }: { href: string; children: string }) {
  return (
    <div>
      <Link href={href} className={buttonClasses("secondary", "sm")}>
        {children}
      </Link>
    </div>
  );
}

function NewEntry({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h3 className="m-0 text-label text-fg-1">{title}</h3>
      {children}
    </div>
  );
}

type SectionProps<T> = { mode: SectionMode; entries: T[]; draft: DraftValues | null };

export function ExperienceSection({ mode, entries, draft }: SectionProps<ExperienceEntry>) {
  const blank = experienceValues(null);
  return (
    <div className="flex flex-col gap-5">
      <EntryList kind="experience" items={experienceItems(entries)} />
      {mode === "profile" ? (
        <AddLink href="/profile/experience/new">Add experience</AddLink>
      ) : (
        <NewEntry title="Add experience">
          <ExperienceForm mode="inline" initial={mergeDraft(blank, draft)} saved={blank} />
        </NewEntry>
      )}
    </div>
  );
}

export function EducationSection({
  mode,
  entries,
  draft,
  courseCounts,
}: SectionProps<EducationEntry> & { courseCounts: Map<string, number> }) {
  const blank = educationValues(null);
  return (
    <div className="flex flex-col gap-5">
      <EntryList kind="education" items={educationItems(entries, courseCounts)} />
      {mode === "profile" ? (
        <AddLink href="/profile/education/new">Add education</AddLink>
      ) : (
        <NewEntry title="Add education">
          <EducationForm mode="inline" initial={mergeDraft(blank, draft)} saved={blank} />
        </NewEntry>
      )}
    </div>
  );
}

export function ProjectsSection({ mode, entries, draft, skillNames }: SectionProps<ProjectEntry> & { skillNames: string[] }) {
  const blank = projectValues(null);
  return (
    <div className="flex flex-col gap-5">
      <EntryList kind="project" items={projectItems(entries)} ordered />
      {mode === "profile" ? (
        <AddLink href="/profile/project/new">Add a project</AddLink>
      ) : (
        <NewEntry title="Add a project">
          <ProjectForm mode="inline" initial={mergeDraft(blank, draft)} saved={blank} skillNames={skillNames} />
        </NewEntry>
      )}
    </div>
  );
}

export function SkillsSection({ skills }: { skills: Skill[] }) {
  return <SkillsEditor skills={skills} />;
}

export function TranscriptSection({
  mode,
  schools,
  courses,
  draft,
}: {
  mode: SectionMode;
  schools: EducationEntry[];
  courses: Course[];
  draft: DraftValues | null;
}) {
  if (schools.length === 0) {
    // US7-2: a course belongs to a school.
    return (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body text-fg-1">Add a school first. Courses are listed under the school they belong to.</p>
        <AddLink href={mode === "setup" ? "/setup/education" : "/profile/education/new"}>Add a school</AddLink>
      </div>
    );
  }
  const options = schools.map((s) => ({ id: s.id, name: s.school }));
  const blank = courseValues(null, schools[0].id);
  const initial = mergeDraft(blank, draft);
  // A draft pointing at a school that's gone falls back to the first one.
  if (!options.some((o) => o.id === initial.educationId)) initial.educationId = schools[0].id;

  return (
    <div className="flex flex-col gap-6">
      {schools.map((school) => (
        <section key={school.id} aria-labelledby={`transcript-${school.id}`} className="flex flex-col gap-4">
          <h3 id={`transcript-${school.id}`} className="m-0 text-label text-fg-1">
            {school.school}
          </h3>
          <EntryList
            kind="course"
            items={courseItems(courses.filter((c) => c.educationId === school.id))}
            empty="No courses yet"
            titleLevel={4}
          />
          <TranscriptReview educationId={school.id} school={school.school} />
        </section>
      ))}
      {mode === "profile" ? (
        <AddLink href="/profile/course/new">Add a course</AddLink>
      ) : (
        <NewEntry title="Add a course by hand">
          <CourseForm mode="inline" initial={initial} saved={blank} schools={options} />
        </NewEntry>
      )}
    </div>
  );
}
