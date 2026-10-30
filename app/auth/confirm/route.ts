import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { startPasswordReset } from "@/db/queries/users";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ token_hash: z.string().min(1), type: z.literal("recovery") });

// The link in the reset email lands here (supabase/templates/recovery.html).
// contracts/auth-actions.md, "GET /auth/confirm".
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const invalid = () => NextResponse.redirect(new URL("/reset-password?error=link_invalid", origin));

  const params = paramsSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!params.success) return invalid();

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: params.data.token_hash, type: "recovery" });
  // Expired or already used links fail here (US5-4).
  if (error || !data.user) return invalid();

  // The inbox is proven: verify the email and open the 15-minute reset window.
  await startPasswordReset(data.user.id);
  return NextResponse.redirect(new URL("/reset-password/new", origin));
}
