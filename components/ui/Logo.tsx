import { cn } from "@/lib/cn";
import { WheelMark } from "./WheelMark";

// Mark + wordmark lockup, as in the TopNav and LoginEdge screens. `compact`
// shows only the mark on phones (the wordmark stays for screen readers), so
// the signed-in top bar fits 360 px with its links (feature 004 added "Jobs").
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-fg-1", className)}>
      <WheelMark size={26} />
      <span className={cn("text-wordmark", compact && "sr-only sm:not-sr-only")}>Mahoraga</span>
    </span>
  );
}
