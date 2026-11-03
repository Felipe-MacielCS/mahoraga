import { redirect } from "next/navigation";

// Profile setup starts at the contact step (feature 002, contracts/routes.md).
// User Story 2 makes this resume the step the user reached.
//
// This page only redirects and never renders, so it is opted out of instant
// navigation validation (node_modules/next/dist/docs/01-app/03-api-reference/
// 03-file-conventions/02-route-segment-config/instant.md, "Disabling instant").
export const instant = false;

export default function SetupPage() {
  redirect("/setup/contact");
}
