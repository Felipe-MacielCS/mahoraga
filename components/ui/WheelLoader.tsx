import { cn } from "@/lib/cn";
import { WheelMark } from "./WheelMark";

type WheelLoaderProps = {
  size: number;
  /** Read by screen readers. */
  label: string;
  className?: string;
};

// The wheel is the only loading indicator (Constitution XI).
export function WheelLoader({ size, label, className }: WheelLoaderProps) {
  return (
    <span role="status" className={cn("inline-flex", className)}>
      <span className="sr-only">{label}</span>
      <WheelMark size={size} bold={size < 48} className="animate-wheel-step" />
    </span>
  );
}
