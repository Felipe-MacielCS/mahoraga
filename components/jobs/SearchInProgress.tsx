"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { WheelLoader } from "@/components/ui/WheelLoader";

// A search still running on the server after the user left and came back
// (FR-012): the page refreshes every 3 seconds until it finishes.

export function SearchInProgress() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3_000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <div className="flex items-center gap-3 rounded-md bg-surface-1 p-5">
      <WheelLoader size={32} label="Search in progress" />
      <p className="m-0 text-body text-fg-1">Search in progress. Results appear here when it finishes.</p>
    </div>
  );
}
