// The PDF's file name (FR-024): First_Last_Resume_Company.pdf, with only
// letters, digits, hyphens and underscores, so it is safe on every system.

function part(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9\s_-]/g, "")
    .trim()
    .split(/[\s_]+/)
    .filter(Boolean)
    .join("_");
}

export function resumeFileName(name: string, company: string | null | undefined): string {
  return `${[part(name), "Resume", part(company)].filter(Boolean).join("_")}.pdf`;
}
