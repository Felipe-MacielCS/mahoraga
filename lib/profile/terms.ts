// Academic terms such as "Fall 2025" or "2026 Spring" (US7). Used to sort
// courses chronologically and by the transcript parser to find term headings.

export const SEASONS = ["Winter", "Spring", "Summer", "Fall"] as const;

const SEASON = SEASONS.join("|");
/** A season and a 4-digit year, in either order ("Fall 2025", "2026 Spring"). */
export const TERM_PATTERN = new RegExp(`\\b(?:(${SEASON})\\s+((?:19|20)\\d{2})|((?:19|20)\\d{2})\\s+(${SEASON}))\\b`, "i");

/** "Fall 2025" for any recognized term, or null. */
export function normalizeTerm(text: string): string | null {
  const match = TERM_PATTERN.exec(text);
  if (!match) return null;
  const season = (match[1] ?? match[4]).toLowerCase();
  const year = match[2] ?? match[3];
  return `${season[0].toUpperCase()}${season.slice(1)} ${year}`;
}

function termOrder(term: string): [number, number] | null {
  const normalized = normalizeTerm(term);
  if (!normalized) return null;
  const [season, year] = normalized.split(" ");
  return [Number(year), SEASONS.findIndex((s) => s === season)];
}

/** Oldest first; terms that aren't a season and year go last, alphabetically. */
export function compareTerms(a: string, b: string): number {
  const x = termOrder(a);
  const y = termOrder(b);
  if (x && y) return x[0] - y[0] || x[1] - y[1];
  if (x) return -1;
  if (y) return 1;
  return a.localeCompare(b);
}
