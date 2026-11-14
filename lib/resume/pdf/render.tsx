import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import type { ResumeContact } from "../profile";
import type { ResumeContent } from "../stored-schema";
import { ResumeDocument } from "./ResumeDocument";

// Renders the resume PDF on the server (research.md §R6). Generation renders
// it to count pages while trimming (fit.ts); the PDF route renders it for
// download. Nothing is stored.

export async function renderResumePdf(content: ResumeContent, contact: ResumeContact): Promise<Buffer> {
  return renderToBuffer(<ResumeDocument content={content} contact={contact} />);
}

export async function countPages(content: ResumeContent, contact: ResumeContact): Promise<number> {
  const pdf = await getDocumentProxy(new Uint8Array(await renderResumePdf(content, contact)));
  return pdf.numPages;
}
