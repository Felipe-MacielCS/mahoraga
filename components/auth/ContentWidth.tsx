"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// The signed-in pages' content width. The resume workspace (feature 003) uses
// the whole window so the PDF preview grows into the space, and so does the
// jobs list (feature 004), with its search panel and list side by side, and
// the "My resumes" grid; every other page keeps the design system's content width.

const FULL_WIDTH = /^\/(resumes(\/(new|[0-9a-f-]{36}))?|jobs)$/;

export function ContentWidth({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <div className={FULL_WIDTH.test(pathname) ? "w-full" : "max-w-content"}>{children}</div>;
}
