// Phone numbers without a library (research.md §R7). Stored as E.164
// ("+15551234567"); numbers without a country code are taken as US (spec Assumptions).

const SEPARATORS = /[\s\-.()]/g;

/** E.164 for a phone number in a common format, or null if it can't be one (FR-005). */
export function normalizePhone(raw: string): string | null {
  const compact = raw.trim().replace(SEPARATORS, "");
  if (compact.startsWith("+")) {
    return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
  }
  if (!/^\d+$/.test(compact)) return null;
  if (compact.length === 10) return `+1${compact}`;
  if (compact.length === 11 && compact.startsWith("1")) return `+${compact}`;
  return null;
}

/** "(555) 123-4567" for US numbers; other countries are shown as stored. */
export function formatPhone(e164: string): string {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return us ? `(${us[1]}) ${us[2]}-${us[3]}` : e164;
}
