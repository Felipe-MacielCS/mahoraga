import { type NextRequest, NextResponse } from "next/server";
import { withRls } from "@/db/client";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { getResume } from "@/db/queries/resumes";
import { resumeFileName } from "@/lib/resume/file-name";
import { isOutOfDate } from "@/lib/resume/fingerprint";
import { renderResumePdf } from "@/lib/resume/pdf/render";
import { displayName } from "@/lib/resume/profile";
import { createClient } from "@/lib/supabase/server";

// GET /api/resumes/[id]/pdf (contracts/routes.md "PDF route"): the stored
// resume as a PDF. It never calls the AI. A resume whose profile items
// changed is refused (FR-031a): this is the export-time traceability check
// of Principle I. `?view=inline` serves the same PDF for the on-page preview
// (FR-024a, research.md §R15); otherwise it downloads.

const failure = (code: "UNAUTHORIZED" | "NOT_FOUND" | "OUT_OF_DATE", status: number) =>
  NextResponse.json({ code }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // The session is checked here too, not only in proxy.ts.
  const supabase = await createClient();
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) return failure("UNAUTHORIZED", 401);
  const { data } = await supabase.auth.getSession();
  if (!data.session) return failure("UNAUTHORIZED", 401);

  const { id } = await params;
  const { resume, profile } = await withRls(data.session.access_token, async (tx) => ({
    resume: await getResume(tx, id),
    profile: await loadProfileForResume(tx),
  }));
  if (!resume || !profile.contact) return failure("NOT_FOUND", 404);
  if (isOutOfDate(resume.fingerprints, profile)) return failure("OUT_OF_DATE", 409);

  // Contact details are always the current ones (FR-031c).
  const pdf = await renderResumePdf(resume.content, profile.contact);
  const fileName = resumeFileName(displayName(profile.contact), resume.company ?? resume.suggestedCompany);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${request.nextUrl.searchParams.get("view") === "inline" ? "inline" : "attachment"}; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
