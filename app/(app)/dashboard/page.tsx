import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getAuthFlags } from "@/db/queries/users";
import { buttonClasses } from "@/components/ui/Button";
import { getUserSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Dashboard · Mahoraga" };

// Placeholder: dashboard content belongs to a later feature. Until profile
// setup is finished, a reminder links back to it (feature 002, spec edge case
// "Signed-in user opens the dashboard before finishing setup").
export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-h1">Dashboard</h1>
      {/* Resume tailoring (feature 003, contracts/routes.md "Navigation"). */}
      <div className="flex flex-wrap gap-3">
        <Link href="/resumes/new" className={buttonClasses("primary")}>
          Tailor a resume
        </Link>
        {/* Job matching (feature 004, contracts/routes.md "Navigation"). */}
        <Link href="/jobs" className={buttonClasses("secondary")}>
          Find matching jobs
        </Link>
        <Link href="/resumes" className={buttonClasses("secondary")}>
          My resumes
        </Link>
      </div>
      {/* The reminder reads the session, so it streams in its own boundary. */}
      <Suspense fallback={null}>
        <SetupReminder />
      </Suspense>
    </div>
  );
}

async function SetupReminder() {
  const { accessToken } = await getUserSession();
  const flags = await getAuthFlags(accessToken);
  if (!flags || flags.profileSetupComplete) return null;
  return (
    <section
      aria-labelledby="setup-reminder"
      className="flex max-w-form flex-col gap-3 rounded-md bg-surface-1 p-5"
    >
      <h2 id="setup-reminder" className="m-0 text-label text-fg-1">
        Finish setting up your profile
      </h2>
      <p className="m-0 text-small text-fg-2">Pick up at the step you reached. You can skip any section after contact details.</p>
      <div>
        <Link href="/setup" className={buttonClasses("secondary", "sm")}>
          Continue setup
        </Link>
      </div>
    </section>
  );
}
