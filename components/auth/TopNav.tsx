import { LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { IconButton } from "@/components/ui/IconButton";
import { Logo } from "@/components/ui/Logo";

// TopNav from design/screens.jsx (TopNav). Nav items arrive with
// later features; the user's email stands in for the name and avatar until
// profiles exist.
export function TopNav({ email }: { email: string }) {
  return (
    <header className="flex h-header shrink-0 items-center gap-4 bg-surface-2 px-5 md:gap-7 md:px-8 lg:px-9">
      <Logo compact />
      <div className="ml-auto flex items-center gap-3">
        {/* Job matching (feature 004, contracts/routes.md "Navigation"), before Resumes. */}
        <Link href="/jobs" className="rounded-sm text-label text-fg-1 focus-visible:shadow-focus focus-visible:outline-none">
          Jobs
        </Link>
        {/* The profile is reachable from every signed-in page (feature 002, FR-013). */}
        <Link href="/resumes" className="rounded-sm text-label text-fg-1 focus-visible:shadow-focus focus-visible:outline-none">
          Resumes
        </Link>
        <Link href="/profile" className="rounded-sm text-label text-fg-1 focus-visible:shadow-focus focus-visible:outline-none">
          Profile
        </Link>
        {/* Hidden on phones so the links fit at 360 px (feature 004 added "Jobs"); long addresses are cut. */}
        <span className="hidden max-w-form truncate text-small text-fg-2 md:inline">{email}</span>
        <form action={signOut}>
          <IconButton type="submit" size="sm" label="Sign out" icon={<LogOut strokeWidth={1.75} />} />
        </form>
      </div>
    </header>
  );
}
