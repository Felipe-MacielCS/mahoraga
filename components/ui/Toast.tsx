import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { WheelMark } from "./WheelMark";

type ToastProps = {
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
};

// Mirrors .mh-toast: inverse surface with the wheel in its on-dark cut.
export function Toast({ children, actionLabel, onAction, className }: ToastProps) {
  return (
    <div
      role="status"
      className={cn(
        "inline-flex min-h-control-lg max-w-form items-center gap-3 rounded-toast bg-surface-inverse py-2 pl-4 pr-3 text-small text-fg-inverse shadow-toast",
        className,
      )}
    >
      <WheelMark size={20} bold variant="on-dark" className="shrink-0" />
      <span>{children}</span>
      {actionLabel ? (
        <button
          type="button"
          onClick={onAction}
          className="ml-1 cursor-pointer rounded-sm border-0 bg-transparent p-2 text-label text-gold-200 hover:bg-fg-inverse/10"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
