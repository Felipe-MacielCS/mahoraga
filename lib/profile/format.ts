// Display helpers for profile entries. Months are stored as "YYYY-MM-01"
// strings and handled as text, so time zones can't shift them.

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2024-03-01" → "Mar 2024"; empty for null. */
export function formatMonth(date: string | null | undefined): string {
  if (!date) return "";
  const [year, month] = date.split("-");
  return `${MONTH_NAMES[Number(month) - 1] ?? ""} ${year}`.trim();
}

/** "2024-03-01" → "2024-03", the value of a month input. */
export function toMonthInput(date: string | null | undefined): string {
  return date ? date.slice(0, 7) : "";
}

/** The first day of the current month, as stored ("YYYY-MM-01"). */
export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

/** Whether a stored month is after the current month (expected graduation). */
export function isFutureMonth(date: string, now = new Date()): boolean {
  return date > currentMonth(now);
}

/** "Mar 2024 – Present", "Mar 2024 – Aug 2024", or just one month. */
export function monthRange(start: string | null, end: string | null, current = false): string {
  const from = formatMonth(start);
  const to = current ? "Present" : formatMonth(end);
  if (from && to) return `${from} – ${to}`;
  return from || to;
}

/** "3.80/4.0" (FR-018a: stored as entered, never computed). */
export function formatGpa(gpa: number, scale: number): string {
  return `${gpa.toFixed(2)}/${scale.toFixed(1)}`;
}

/** "3", "3.5" or "0.25" credits, without trailing zeros. */
export function formatCredits(credits: number): string {
  return String(Number(credits.toFixed(2)));
}
