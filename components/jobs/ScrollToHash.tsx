"use client";

import { useEffect } from "react";

// "Back to matching jobs" returns to /jobs#job-<id> (US2-4). The list streams
// in after the page shell, and a client navigation may reuse the kept page,
// so the browser's own jump to the anchor can miss it: scroll it into view
// once the list is on screen, and again if the hash changes.

export function ScrollToHash() {
  useEffect(() => {
    const scroll = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id.startsWith("job-")) document.getElementById(id)?.scrollIntoView({ block: "center" });
    };
    scroll();
    window.addEventListener("hashchange", scroll);
    return () => window.removeEventListener("hashchange", scroll);
  }, []);
  return null;
}
