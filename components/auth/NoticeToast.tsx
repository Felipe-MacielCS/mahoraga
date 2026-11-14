"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Toast } from "@/components/ui/Toast";
import { isNotice, noticeMessages } from "@/lib/auth/messages";

// Shows ?notice= messages (Google cancelled or unavailable, signed out) as a
// toast at the bottom of the screen, as in the design's app shell.
export function NoticeToast() {
  const notice = useSearchParams().get("notice");
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!isNotice(notice) || dismissed === notice) return null;

  return (
    <div className="fixed bottom-5 left-1/2 z-10 -translate-x-1/2">
      <Toast actionLabel="Dismiss" onAction={() => setDismissed(notice)}>
        {noticeMessages[notice]}
      </Toast>
    </div>
  );
}
