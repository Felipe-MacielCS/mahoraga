// Tool and technology names in a bullet (FR-008a, research.md §R13). A term
// is any word after the opening verb that starts with a capital letter or
// contains a digit, ".", "+", "#" or "/" (Kubernetes, Node.js, C#, CI/CD,
// SIEM), plus technologies usually written in lowercase. Each term must
// appear in the text the bullet is allowed to draw on.

const LOWERCASE_TECH = new Set([
  "docker",
  "kubernetes",
  "k8s",
  "python",
  "java",
  "javascript",
  "typescript",
  "linux",
  "unix",
  "bash",
  "powershell",
  "sql",
  "mysql",
  "postgresql",
  "postgres",
  "mongodb",
  "redis",
  "react",
  "angular",
  "vue",
  "node",
  "django",
  "flask",
  "spring",
  "kotlin",
  "swift",
  "rust",
  "golang",
  "ruby",
  "php",
  "perl",
  "scala",
  "terraform",
  "ansible",
  "jenkins",
  "git",
  "github",
  "gitlab",
  "jira",
  "aws",
  "azure",
  "gcp",
  "splunk",
  "tableau",
  "excel",
  "salesforce",
  "graphql",
  "kafka",
  "spark",
  "hadoop",
  "tensorflow",
  "pytorch",
  "pandas",
  "numpy",
  "figma",
  "wireshark",
  "nmap",
]);

/** Leading and trailing punctuation that isn't part of a name ("(React)," → "React"). */
const trim = (word: string) => word.replace(/^[("'“‘[]+/, "").replace(/(['’]s)?[)"'”’\],;:!?]*\.?$/, "");

export function termsOf(text: string): string[] {
  const words = text.trim().split(/\s+/).slice(1).map(trim).filter(Boolean);
  return words.filter((word) => {
    if (/^[$\d]/.test(word)) return false; // numbers are the number check's job
    if (word === "I") return false; // the pronoun check's job
    return /^[A-Z]/.test(word) || /[0-9.+#/]/.test(word.slice(1)) || LOWERCASE_TECH.has(word.toLowerCase());
  });
}

/** True when every term of `text` appears, ignoring case, somewhere in `allowed`. */
export function termsAllowed(text: string, allowed: string): boolean {
  const haystack = allowed.toLowerCase();
  return termsOf(text).every((term) => haystack.includes(term.toLowerCase()));
}
