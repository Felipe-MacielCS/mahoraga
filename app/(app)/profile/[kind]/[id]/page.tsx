import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { withRls } from "@/db/client";
import { getDraft } from "@/db/queries/drafts";
import { entryDeletionImpact, getEducation, getExperience, getProject, listEducation } from "@/db/queries/entries";
import { listSkills } from "@/db/queries/skills";
import { getCourse } from "@/db/queries/transcript";
import { CourseForm } from "@/components/profile/CourseForm";
import { EducationForm } from "@/components/profile/EducationForm";
import { EntryDelete } from "@/components/profile/EntryDelete";
import { ExperienceForm } from "@/components/profile/ExperienceForm";
import { courseValues, educationValues, experienceValues, mergeDraft, projectValues } from "@/components/profile/entry-values";
import { ProjectForm } from "@/components/profile/ProjectForm";
import { buttonClasses } from "@/components/ui/Button";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getUserSession } from "@/lib/auth/session";
import { ENTRY_KINDS, type EntryKind } from "@/lib/profile/schemas";

export const metadata: Metadata = { title: "Profile entry · Mahoraga" };

// One entry's page: /profile/<kind>/new or /profile/<kind>/<id> (contracts/
// routes.md). An unknown ID and another user's ID look the same: not found
// (FR-025). The ID in the URL never changes after saving (US3-5).

type EntryPageProps = { params: Promise<{ kind: string; id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nouns: Record<EntryKind, string> = {
  experience: "experience",
  education: "education",
  project: "project",
  course: "course",
};

export default function EntryPage({ params }: EntryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-8">
          <WheelLoader size={40} label="Loading" />
        </div>
      }
    >
      <Entry params={params} />
    </Suspense>
  );
}

function isKind(value: string): value is EntryKind {
  return (ENTRY_KINDS as readonly string[]).includes(value);
}

async function Entry({ params }: EntryPageProps) {
  const { kind, id: rawId } = await params;
  if (!isKind(kind) || (rawId !== "new" && !UUID.test(rawId))) notFound();
  const id = rawId === "new" ? undefined : rawId;
  const formKey = `${kind}:${id ?? "new"}`;

  const { accessToken } = await getUserSession();
  const content = await withRls(accessToken, async (tx) => {
    const draft = await getDraft(tx, formKey);
    switch (kind) {
      case "experience": {
        const entry = id ? await getExperience(tx, id) : null;
        return { kind, found: !id || !!entry, name: entry?.title, entry, draft } as const;
      }
      case "education": {
        const entry = id ? await getEducation(tx, id) : null;
        const impact = id && entry ? await entryDeletionImpact(tx, "education", id) : null;
        const courses = impact?.ok ? (impact.data?.courses ?? 0) : 0;
        return { kind, found: !id || !!entry, name: entry?.school, entry, draft, courses } as const;
      }
      case "project": {
        const entry = id ? await getProject(tx, id) : null;
        const skillNames = (await listSkills(tx)).map((s) => s.name);
        return { kind, found: !id || !!entry, name: entry?.name, entry, draft, skillNames } as const;
      }
      case "course": {
        const entry = id ? await getCourse(tx, id) : null;
        const schools = (await listEducation(tx)).map((s) => ({ id: s.id, name: s.school }));
        return { kind, found: !id || !!entry, name: entry?.title, entry, draft, schools } as const;
      }
    }
  });
  if (!content.found) notFound();

  const heading = `${id ? "Edit" : "Add"} ${nouns[kind]}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div>
          <Link href="/profile" className={buttonClasses("ghost", "sm")}>
            Back to profile
          </Link>
        </div>
        <h1 className="m-0 text-h1">{heading}</h1>
      </div>

      {content.kind === "experience" ? (
        <ExperienceForm
          mode="page"
          entryId={id}
          initial={mergeDraft(experienceValues(content.entry), content.draft)}
          saved={experienceValues(content.entry)}
        />
      ) : null}
      {content.kind === "education" ? (
        <EducationForm
          mode="page"
          entryId={id}
          initial={mergeDraft(educationValues(content.entry), content.draft)}
          saved={educationValues(content.entry)}
        />
      ) : null}
      {content.kind === "project" ? (
        <ProjectForm
          mode="page"
          entryId={id}
          initial={mergeDraft(projectValues(content.entry), content.draft)}
          saved={projectValues(content.entry)}
          skillNames={content.skillNames}
        />
      ) : null}
      {content.kind === "course" ? (
        content.schools.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-body text-fg-1">Add a school first. Courses are listed under the school they belong to.</p>
            <div>
              <Link href="/profile/education/new" className={buttonClasses("secondary", "sm")}>
                Add a school
              </Link>
            </div>
          </div>
        ) : (
          <CourseForm
            mode="page"
            entryId={id}
            initial={mergeDraft(courseValues(content.entry, content.schools[0].id), content.draft)}
            saved={courseValues(content.entry, content.schools[0].id)}
            schools={content.schools}
          />
        )
      ) : null}

      {id && content.name ? (
        <section aria-label="Delete" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <EntryDelete
              kind={kind}
              id={id}
              name={content.name}
              extra={
                content.kind === "education" && content.courses > 0
                  ? `Its ${content.courses} ${content.courses === 1 ? "course" : "courses"} will also be deleted.`
                  : undefined
              }
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
