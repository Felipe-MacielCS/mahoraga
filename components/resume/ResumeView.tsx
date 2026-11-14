import { formatPhone } from "@/lib/profile/phone";
import { displayName, type ResumeContact } from "@/lib/resume/profile";
import type { ResumeContent, ResumeEntry, SectionKey, SourcedText } from "@/lib/resume/stored-schema";

// The resume as plain text on the page, for an out-of-date resume only: it
// can be read, but not rendered as a PDF or downloaded (FR-024a, FR-031a).
// Current resumes are previewed as the PDF itself (ResumePdfPreview).

const HEADINGS: Record<SectionKey, string> = {
  summary: "Summary",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  skills: "Skills",
};

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

type Props = {
  content: ResumeContent;
  contact: ResumeContact;
};

function Bullets({ bullets }: { bullets: SourcedText[] }) {
  return (
    <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
      {bullets.map((bullet) => (
        <li key={bullet.text} className="text-body text-fg-1">
          {bullet.text}
        </li>
      ))}
    </ul>
  );
}

function Entry({ entry }: { entry: ResumeEntry }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="m-0 text-label text-fg-1">
          {entry.heading}
          {entry.subheading ? <span className="text-body text-fg-2">{`, ${entry.subheading}`}</span> : null}
        </p>
        {entry.dates ? <span className="text-small text-fg-2">{entry.dates}</span> : null}
      </div>
      <Bullets bullets={entry.bullets} />
    </div>
  );
}

function SectionBody({ section, content }: { section: SectionKey; content: ResumeContent }) {
  switch (section) {
    case "summary":
      return (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {(content.summary ?? []).map((sentence) => (
            <li key={sentence.text} className="text-body text-fg-1">
              {sentence.text}
            </li>
          ))}
        </ul>
      );
    case "experience":
      return content.experience.map((entry) => <Entry key={entry.id} entry={entry} />);
    case "projects":
      return content.projects.map((entry) => <Entry key={entry.id} entry={entry} />);
    case "education":
      return content.education.map((entry) => (
        <div key={entry.id} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="m-0 text-label text-fg-1">{entry.school}</p>
            {entry.dates ? <span className="text-small text-fg-2">{entry.dates}</span> : null}
          </div>
          <p className="m-0 text-body text-fg-1">
            {[[entry.credential, entry.fieldOfStudy].filter(Boolean).join(", "), entry.gpa ? `GPA ${entry.gpa}` : null, entry.honors]
              .filter(Boolean)
              .join(" | ")}
          </p>
          {entry.courses.length > 0 ? (
            <p className="m-0 text-body text-fg-1">
              <span className="text-label">Relevant Coursework: </span>
              {entry.courses.map((course) => course.title).join(", ")}
            </p>
          ) : null}
        </div>
      ));
    case "skills":
      return content.skills.map((group) => (
        <p key={group.category ?? "other"} className="m-0 text-body text-fg-1">
          {group.category ? <span className="text-label">{`${group.category}: `}</span> : null}
          {group.items.map((skill) => skill.name).join(", ")}
        </p>
      ));
  }
}

export function ResumeView({ content, contact }: Props) {
  const contactItems: { text: string; href?: string }[] = [{ text: contact.contactEmail, href: `mailto:${contact.contactEmail}` }];
  if (contact.phone) contactItems.push({ text: formatPhone(contact.phone) });
  for (const url of [contact.linkedinUrl, contact.githubUrl, contact.websiteUrl]) if (url) contactItems.push({ text: shortUrl(url), href: url });

  return (
    <section aria-label="Resume text" className="flex flex-col gap-5 rounded-md bg-surface-1 p-6">
      <header className="flex flex-col gap-1">
        <h2 className="m-0 text-h2 text-fg-1">{displayName(contact)}</h2>
        <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-small text-fg-2">
          {contactItems.map((item) =>
            item.href ? (
              <a key={item.text} href={item.href} className="text-fg-1 underline">
                {item.text}
              </a>
            ) : (
              <span key={item.text}>{item.text}</span>
            ),
          )}
        </p>
      </header>
      {content.sectionOrder.map((section) => (
        <section key={section} aria-labelledby={`resume-${section}`} className="flex flex-col gap-3">
          <h3 id={`resume-${section}`} className="m-0 text-h3 text-fg-1">
            {HEADINGS[section]}
          </h3>
          <SectionBody section={section} content={content} />
        </section>
      ))}
    </section>
  );
}
