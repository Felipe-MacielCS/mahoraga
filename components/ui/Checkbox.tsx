import { type InputHTMLAttributes, useId } from "react";
import { cn } from "@/lib/cn";

// Native checkbox with a visible, clickable label. The brand color is used
// only for the checked mark, never for text.

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
};

export function Checkbox({ label, id, className, ...rest }: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <input
        id={inputId}
        type="checkbox"
        className="size-icon shrink-0 cursor-pointer rounded-sm accent-brand focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed"
        {...rest}
      />
      <label htmlFor={inputId} className="cursor-pointer text-body text-fg-1">
        {label}
      </label>
    </div>
  );
}
