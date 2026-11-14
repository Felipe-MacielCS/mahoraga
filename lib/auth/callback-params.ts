import { z } from "zod";
import type { Notice } from "./messages";

// Query parameters Supabase sends back to /auth/callback after Google.

const codeSchema = z.object({ code: z.string().min(1) });
const errorSchema = z.object({ error: z.string().min(1) });

export type CallbackParams = { kind: "code"; code: string } | { kind: "notice"; notice: Notice };

export function parseCallbackParams(searchParams: URLSearchParams): CallbackParams {
  const values = Object.fromEntries(searchParams);

  const failure = errorSchema.safeParse(values);
  if (failure.success) {
    // access_denied is what Google returns when the user cancels or denies (FR-007).
    return { kind: "notice", notice: failure.data.error === "access_denied" ? "google_cancelled" : "google_unavailable" };
  }

  const success = codeSchema.safeParse(values);
  if (success.success) return { kind: "code", code: success.data.code };

  return { kind: "notice", notice: "google_unavailable" };
}
