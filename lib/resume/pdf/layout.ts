import { StyleSheet } from "@react-pdf/renderer";

// The resume PDF layout (FR-017 to FR-021a, research.md §R16): a classic
// one-column ATS resume on US Letter, black on white, one embedded font.
// Sizes are in points (72 per inch). Trimming never shrinks anything; the
// fill loop may only step the scale up, to an 11 pt body at most (FR-016a, FR-018).

export const RESUME_LAYOUT = {
  font: "Liberation Sans",
  margin: 36, // 0.5 in
  nameSize: 18,
  headingSize: 11.5,
  scales: [
    { bodySize: 10, lineHeight: 1.2, sectionGap: 8, entryGap: 5 },
    { bodySize: 10.5, lineHeight: 1.25, sectionGap: 10, entryGap: 6 },
    { bodySize: 11, lineHeight: 1.3, sectionGap: 12, entryGap: 7 },
  ],
} as const;

export type ScaleStep = 0 | 1 | 2;

export function stylesFor(step: ScaleStep = 0) {
  const scale = RESUME_LAYOUT.scales[step];
  return StyleSheet.create({
    page: {
      paddingTop: RESUME_LAYOUT.margin - 4,
      paddingBottom: RESUME_LAYOUT.margin,
      paddingHorizontal: RESUME_LAYOUT.margin,
      fontFamily: RESUME_LAYOUT.font,
      fontSize: scale.bodySize,
      lineHeight: scale.lineHeight,
      color: "#000000",
      backgroundColor: "#FFFFFF",
    },
    name: { fontSize: RESUME_LAYOUT.nameSize, fontWeight: 700, textAlign: "center", lineHeight: 1.15 },
    contact: { textAlign: "center", marginTop: 2 },
    link: { color: "#000000", textDecoration: "underline" },
    section: { marginTop: scale.sectionGap },
    heading: {
      fontSize: RESUME_LAYOUT.headingSize,
      fontWeight: 700,
      borderBottomWidth: 0.75,
      borderBottomColor: "#000000",
      paddingBottom: 1,
      marginBottom: 3,
    },
    entry: { marginBottom: scale.entryGap },
    entryRow: { flexDirection: "row", justifyContent: "space-between" },
    entryTitle: { fontWeight: 700, flexShrink: 1 },
    right: { marginLeft: 8, textAlign: "right" },
    bullet: { flexDirection: "row", paddingLeft: 12 },
    bulletMark: { width: 9 },
    bulletText: { flex: 1 },
    indented: { paddingLeft: 12 },
    label: { fontWeight: 700 },
  });
}
