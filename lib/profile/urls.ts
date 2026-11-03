// Links on the profile (FR-006, research.md §R7). A link typed without a
// scheme gets https://; only http and https are accepted. The stored value is
// what the user typed (trimmed), plus the scheme when it was missing.

export const URL_MAX = 2048;

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** The link to store, or null when it isn't a web address. */
export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  const withScheme = HAS_SCHEME.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  // A real site has a dot in its host ("example.dev"), which also rules out "localhost".
  if (!parsed.hostname.includes(".") || /\s/.test(trimmed)) return null;
  return withScheme;
}

export function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

export function isLinkedInHost(host: string): boolean {
  return host === "linkedin.com" || host.endsWith(".linkedin.com");
}

export function isGitHubHost(host: string): boolean {
  return host === "github.com" || host === "www.github.com";
}
