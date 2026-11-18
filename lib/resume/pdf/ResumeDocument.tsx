import path from "node:path";
import { Document, Font, Link, Page, Text, View } from "@react-pdf/renderer";
import { formatPhone } from "@/lib/profile/phone";
import { displayName, type ResumeContact } from "../profile";
import type { ResumeContent, ResumeEntry, SectionKey } from "../stored-schema";
import { RESUME_LAYOUT, type ScaleStep, stylesFor } from "./layout";

// The resume as a PDF (FR-017 to FR-022, research.md §R16): one column, real
// text in reading order, the name and contact line centered at the top of the
// body, headings in capitals, no header, footer, tables or images. The same
// PDF is the preview and the download (FR-024a).

const FONTS = path.join(process.cwd(), "lib", "resume", "fonts");

Font.register({
  family: RESUME_LAYOUT.font,
  fonts: [
    { src: path.join(FONTS, "LiberationSans-Regular.ttf"), fontWeight: 400 },
    { src: path.join(FONTS, "LiberationSans-Bold.ttf"), fontWeight: 700 },
  ],
});
// Never hyphenate: a split word reads as two words to a parser.
Font.registerHyphenationCallback((word) => [word]);

// Written in capitals in the text itself, so parsers read them that way too (FR-019).
const HEADINGS: Record<SectionKey, string> = {
  summary: "SUMMARY",
  experience: "EXPERIENCE",
  projects: "PROJECTS",
  education: "EDUCATION",
  skills: "SKILLS",
};

/** A readable short form for a link: no scheme, no "www.", no trailing slash. */
export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

type Styles = ReturnType<typeof stylesFor>;

function ContactLine({ contact, styles }: { contact: ResumeContact; styles: Styles }) {
  const items: { text: string; href?: string }[] = [{ text: contact.contactEmail, href: `mailto:${contact.contactEmail}` }];
  if (contact.phone) items.push({ text: formatPhone(contact.phone) });
  for (const url of [contact.linkedinUrl, contact.githubUrl, contact.websiteUrl]) {
    if (url) items.push({ text: shortUrl(url), href: url });
  }
  return (
    <Text style={styles.contact}>
      {items.map((item, i) => (
        <Text key={item.text}>
          {item.href ? (
            <Link src={item.href} style={styles.link}>
              {item.text}
            </Link>
          ) : (
            item.text
          )}
          {/* The separator sticks to the item before it, so a line only breaks after a "|". */}
          {i < items.length - 1 ? "\u00a0\u00a0|\u00a0 " : ""}
        </Text>
      ))}
    </Text>
  );
}

function Entry({ entry, styles }: { entry: ResumeEntry; styles: Styles }) {
  return (
    <View style={styles.entry} wrap={false}>
      <View style={styles.entryRow}>
        <Text style={styles.entryTitle}>{entry.subheading ? `${entry.heading} — ${entry.subheading}` : entry.heading}</Text>
        {entry.dates ? <Text style={styles.right}>{entry.dates}</Text> : null}
      </View>
      {entry.bullets.map((bullet) => (
        <View key={bullet.text} style={styles.bullet}>
          <Text style={styles.bulletMark}>•</Text>
          <Text style={styles.bulletText}>{bullet.text}</Text>
        </View>
      ))}
    </View>
  );
}

function SectionBody({ section, content, styles }: { section: SectionKey; content: ResumeContent; styles: Styles }) {
  switch (section) {
    case "summary":
      return <Text>{(content.summary ?? []).map((s) => s.text.replace(/\.?$/, ".")).join(" ")}</Text>;
    case "experience":
      return content.experience.map((entry) => <Entry key={entry.id} entry={entry} styles={styles} />);
    case "projects":
      return content.projects.map((entry) => <Entry key={entry.id} entry={entry} styles={styles} />);
    case "education":
      return content.education.map((entry) => (
        <View key={entry.id} style={styles.entry} wrap={false}>
          <View style={styles.entryRow}>
            <Text style={styles.entryTitle}>{entry.school}</Text>
            {entry.dates ? <Text style={styles.right}>{entry.dates}</Text> : null}
          </View>
          <View style={styles.entryRow}>
            <Text>{[entry.credential, entry.fieldOfStudy].filter(Boolean).join(", ")}</Text>
            {entry.gpa ? <Text style={styles.right}>{`GPA: ${entry.gpa}`}</Text> : null}
          </View>
          {entry.courses.length > 0 ? (
            <Text style={styles.indented}>
              <Text style={styles.label}>Relevant coursework: </Text>
              {entry.courses.map((course) => course.title).join(", ")}
            </Text>
          ) : null}
          {entry.honors ? (
            <Text style={styles.indented}>
              <Text style={styles.label}>Honors: </Text>
              {entry.honors}
            </Text>
          ) : null}
        </View>
      ));
    case "skills":
      return content.skills.map((group) => (
        <Text key={group.category ?? "other"}>
          {group.category ? <Text style={styles.label}>{`${group.category}: `}</Text> : null}
          {group.items.map((skill) => skill.name).join(", ")}
        </Text>
      ));
  }
}

export function ResumeDocument({ content, contact }: { content: ResumeContent; contact: ResumeContact }) {
  const name = displayName(contact);
  const styles = stylesFor((content.layout?.scale ?? 0) as ScaleStep);
  return (
    <Document title={`${name} Resume`} author={name} creator="Mahoraga" producer="Mahoraga">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.name}>{name.toUpperCase()}</Text>
        <ContactLine contact={contact} styles={styles} />
        {content.sectionOrder.map((section) => (
          <View key={section} style={styles.section}>
            <Text style={styles.heading}>{HEADINGS[section]}</Text>
            <SectionBody section={section} content={content} styles={styles} />
          </View>
        ))}
      </Page>
    </Document>
  );
}
