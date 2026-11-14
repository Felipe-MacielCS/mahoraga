// Number and date tokens for the truthfulness check (research.md §R4,
// Principle I): every token in a bullet must appear among its sources' tokens.

// Digits with thousands separators and decimals, plus a %, k or m suffix.
const NUMBER = /(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\s?%|[kKmM]\b)?/g;

// "one" is left out on purpose: "one of the…" is far more common in bullets
// than the number, and rejecting it would only produce false alarms.
const WORDS: Record<string, string> = {
  zero: "0",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  thirteen: "13",
  fourteen: "14",
  fifteen: "15",
  sixteen: "16",
  seventeen: "17",
  eighteen: "18",
  nineteen: "19",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  sixty: "60",
  seventy: "70",
  eighty: "80",
  ninety: "90",
  hundred: "100",
  thousand: "1000",
  million: "1000000",
  dozen: "12",
};

const WORD = new RegExp(`\\b(${Object.keys(WORDS).join("|")})\\b`, "gi");

/** The normalized numbers in a text: "1,000" → "1000", "40 %" → "40%", "$5K" → "5k", "twelve" → "12". */
export function numberTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const match of text.matchAll(NUMBER)) {
    const whole = match[1].replaceAll(",", "");
    const suffix = (match[3] ?? "").trim().toLowerCase();
    tokens.add(`${whole}${match[2] ?? ""}${suffix}`);
  }
  for (const match of text.matchAll(WORD)) tokens.add(WORDS[match[1].toLowerCase()]);
  return tokens;
}

/** Tokens of a "YYYY-MM-DD" month: its year (bullets mention years, not month numbers). */
export function monthTokens(month: string | null | undefined): string[] {
  return month ? [month.slice(0, 4)] : [];
}

export function union(...sets: Iterable<string>[]): Set<string> {
  const out = new Set<string>();
  for (const set of sets) for (const token of set) out.add(token);
  return out;
}
