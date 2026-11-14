import { type NextRequest, NextResponse } from "next/server";
import { type ImportErrorCode, importTranscript, MAX_TRANSCRIPT_BYTES } from "@/lib/profile/transcript-import.server";
import { createClient } from "@/lib/supabase/server";

// POST /api/profile/transcript (contracts/transcript-import.md). A route
// handler rather than a Server Action, so only this endpoint accepts a 4 MB
// body; the app-wide Server Action limit stays at its default (research.md §R4).
// It returns a preview for review and stores nothing.

const MULTIPART_OVERHEAD = 64 * 1024;

const statusFor: Record<ImportErrorCode, number> = {
  FILE_TOO_LARGE: 413,
  NOT_PDF: 415,
  UNREADABLE: 422,
  NO_TEXT: 422,
  NO_COURSES: 422,
  NOT_FOUND: 404,
  UNKNOWN: 500,
};

const failure = (code: ImportErrorCode | "UNAUTHORIZED", status: number) =>
  NextResponse.json({ code }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  // The session is checked here too, not only in proxy.ts (FR-018).
  const supabase = await createClient();
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) return failure("UNAUTHORIZED", 401);
  const { data } = await supabase.auth.getSession();
  if (!data.session) return failure("UNAUTHORIZED", 401);

  // Refuse an oversized upload before reading the body.
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_TRANSCRIPT_BYTES + MULTIPART_OVERHEAD) return failure("FILE_TOO_LARGE", 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return failure("NOT_PDF", 415);
  }

  const result = await importTranscript({
    file: form.get("file"),
    educationId: form.get("educationId"),
    accessToken: data.session.access_token,
  });
  if (!result.ok) return failure(result.code, statusFor[result.code]);
  return NextResponse.json(result.preview, { headers: { "Cache-Control": "no-store" } });
}
