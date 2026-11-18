import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

// Tag from design/screens.jsx (.mh-tag): a selectable pill, announced as a
// toggle with aria-pressed. Selected uses the light brand tint as a fill and
// keeps dark text.

type TagProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { selected: boolean };

export function Tag({ selected, className, children, ...rest }: TagProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex h-field items-center gap-2 rounded-pill border-[length:var(--border-w)] px-4 text-label text-fg-1 transition duration-120 focus-visible:shadow-focus focus-visible:outline-none",
        selected ? "border-outline bg-brand-light" : "border-border-subtle bg-surface-1 hover:border-border-input",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
