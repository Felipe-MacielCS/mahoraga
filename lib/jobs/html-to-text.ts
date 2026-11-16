// HTML postings to plain readable text (FR-007, research.md §R4). Nothing is
// ever rendered as HTML: React escapes the result. Block tags become line
// breaks, list items become "- ", script and style disappear with their
// content, every other tag is dropped, and entities are decoded.

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™",
  eacute: "é", egrave: "è", ecirc: "ê", aacute: "á", agrave: "à", acirc: "â", iacute: "í", oacute: "ó", ocirc: "ô",
  uacute: "ú", ntilde: "ñ", ccedil: "ç", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß",
  euro: "€", pound: "£", times: "×", deg: "°",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
    }
    return NAMED[code] ?? NAMED[code.toLowerCase()] ?? match;
  });
}

const BLOCK = /<\/?(?:p|div|h[1-6]|ul|ol|section|article|header|footer|table|tr|blockquote|pre)\b[^>]*>/gi;

function stripTags(html: string): string {
  return html
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*$/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/li\s*>/gi, "")
    .replace(BLOCK, "\n\n")
    .replace(/<\/?[a-z][^>]*>/gi, "");
}

const looksEscaped = (text: string) => /&lt;\/?[a-z][^&]*&gt;/i.test(text) && !/<\/?[a-z][^>]*>/i.test(text);

/** Real HTML tags still in the text after a pass: the posting was escaped more than once. */
const LEFTOVER_TAG =
  /<\/?(?:p|div|span|a|br|li|ul|ol|h[1-6]|strong|em|b|i|u|section|article|header|footer|table|tbody|thead|tr|td|th|img|hr|blockquote|pre|code|font)\b[^>]*>/i;

function onePass(input: string): string {
  // Greenhouse sends HTML-escaped HTML: unescape once to get the markup.
  const html = looksEscaped(input) ? decodeEntities(input) : input;
  return decodeEntities(stripTags(html));
}

export function htmlToText(input: string): string {
  // Some Arbeitnow postings (e.g. GitLab's) are escaped twice, or mix real and
  // escaped tags: decoding once leaves literal "<p>" and links in the text, so
  // convert again while known tags remain (at most three passes).
  let text = onePass(input);
  const leftover = (t: string) => LEFTOVER_TAG.test(t) || LEFTOVER_TAG.test(decodeEntities(t));
  for (let pass = 1; pass < 3 && leftover(text); pass++) text = onePass(text);
  return text
    .replace(/ /g, " ")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
