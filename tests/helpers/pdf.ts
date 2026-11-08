// Writes minimal, valid PDF 1.4 files for the transcript fixtures
// (specs/002-user-profile/research.md §R11), so no PDF library is needed.
// Every file this produces holds fake data only (Constitution V).
//
// Plain TypeScript with no enums or parameter properties, so Node 24 can run
// it directly (tests/fixtures/transcripts/build.ts).

/** Text placed at an x position on one line. */
export type PdfCell = { x: number; text: string };

/** One line: plain text at the left margin, or several positioned cells. */
export type PdfLine = string | PdfCell[];

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const LEFT_MARGIN = 50;
const TOP = 742;
const LINE_HEIGHT = 14;

function escapePdfText(text: string): string {
  if (!/^[\x20-\x7e]*$/.test(text)) throw new Error(`fixture text must be printable ASCII: ${text}`);
  return text.replace(/[\\()]/g, (c) => `\\${c}`);
}

function pageContent(lines: PdfLine[]): string {
  const ops: string[] = [];
  lines.forEach((line, i) => {
    const y = TOP - i * LINE_HEIGHT;
    const cells = typeof line === "string" ? [{ x: LEFT_MARGIN, text: line }] : line;
    for (const cell of cells) {
      if (cell.text === "") continue;
      ops.push(`BT /F1 10 Tf 1 0 0 1 ${cell.x} ${y} Tm (${escapePdfText(cell.text)}) Tj ET`);
    }
  });
  return ops.join("\n");
}

/** Serializes numbered objects (1..n) into a PDF with a correct xref table. */
function assemble(objects: string[]): Uint8Array {
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  // Content is ASCII only, so string length equals byte length.
  return new TextEncoder().encode(out);
}

function buildPdf(pageStreams: string[]): Uint8Array {
  // 1 catalog, 2 pages, 3 font, then a page object and its content stream per page.
  const kids = pageStreams.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pageStreams.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  pageStreams.forEach((stream, i) => {
    const contentRef = 5 + i * 2;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentRef} 0 R >>`,
    );
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  return assemble(objects);
}

/** A text PDF with one page per inner array of lines. */
export function buildTextPdf(pages: PdfLine[][]): Uint8Array {
  return buildPdf(pages.map(pageContent));
}

/** A valid PDF whose only page has a drawing and no text layer (like a scan). */
export function buildImageOnlyPdf(): Uint8Array {
  return buildPdf(["0.5 g 50 400 m 550 400 l 550 700 l 50 700 l f"]);
}

/** Starts like a PDF but is not one (the structure after the header is garbage). */
export function buildCorruptPdf(): Uint8Array {
  return new TextEncoder().encode("%PDF-1.4\nthis is not a real pdf body\n\x00\x01\x02 broken xref\n%%EOF\n");
}
