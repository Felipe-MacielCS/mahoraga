import { cn } from "@/lib/cn";
import { WheelMark } from "./WheelMark";

// Mark + wordmark lockup, as in the TopNav and LoginEdge screens.
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-fg-1", className)}>
      <WheelMark size={26} />
      <span className="text-wordmark">Mahoraga</span>
    </span>
  );
}
