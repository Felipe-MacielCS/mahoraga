import { redirect } from "next/navigation";
import { withRls } from "@/db/client";
import { getProfile } from "@/db/queries/profile";
import { getAuthFlags } from "@/db/queries/users";
import { getUserSession } from "@/lib/auth/session";
import { isStep } from "@/lib/profile/setup-steps";

// Resumes setup at the step the user reached, or goes to the dashboard once
// setup is complete (contracts/routes.md, FR-012b).
//
// This page only redirects and never renders, so it is opted out of instant
// navigation validation (node_modules/next/dist/docs/01-app/03-api-reference/
// 03-file-conventions/02-route-segment-config/instant.md, "Disabling instant").
export const instant = false;

export default async function SetupPage() {
  const { accessToken } = await getUserSession();
  const flags = await getAuthFlags(accessToken);
  if (flags?.profileSetupComplete) redirect("/dashboard");
  const profile = await withRls(accessToken, getProfile);
  const step = profile?.setupStep ?? "contact";
  redirect(`/setup/${isStep(step) ? step : "contact"}`);
}
