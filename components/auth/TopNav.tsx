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
    <header className="flex h-header shrink-0 items-center gap-7 bg-surface-2 px-5 md:px-8 lg:px-9">
      <Logo />
      <div className="ml-auto flex items-center gap-3">
        {/* The profile is reachable from every signed-in page (feature 002, FR-013). */}
        <Link href="/resumes" className="rounded-sm text-label text-fg-1 focus-visible:shadow-focus focus-visible:outline-none">
          Resumes
        </Link>
        <Link href="/profile" className="rounded-sm text-label text-fg-1 focus-visible:shadow-focus focus-visible:outline-none">
          Profile
        </Link>
        <span className="text-small text-fg-2">{email}</span>
        <form action={signOut}>
          <IconButton type="submit" size="sm" label="Sign out" icon={<LogOut strokeWidth={1.75} />} />
        </form>
      </div>
    </header>
  );
}
