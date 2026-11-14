import { type SelectHTMLAttributes, useId } from "react";
import { cn } from "@/lib/cn";

// Native select with TextField's label, message and border rules. Native so
// keyboard, screen-reader and mobile behavior come for free.

export type SelectOption = { value: string; label: string };

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> & {
  label: string;
  options: SelectOption[];
  error?: string;
  hint?: string;
  hideLabel?: boolean;
};

export function Select({ label, options, error, hint, hideLabel, id, className, ...rest }: SelectProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={inputId} className={cn("text-label text-fg-1", hideLabel && "sr-only")}>
        {label}
      </label>
      <select
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className="h-field w-full px-field-x rounded-md border-[length:var(--border-w)] border-border-input bg-surface-1 text-body text-fg-1 transition duration-120 hover:border-outline focus:border-outline focus:shadow-focus focus:outline-none aria-invalid:border-danger-fg disabled:bg-surface-2 disabled:cursor-not-allowed"
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {message ? (
        <span id={messageId} className={cn("text-small", error ? "text-danger-fg" : "text-fg-2")}>
          {message}
        </span>
      ) : null}
    </div>
  );
}
