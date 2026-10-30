import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import { cn } from "@/lib/cn";

// Mirrors .mh-field / .mh-label / .mh-input / .mh-error. The rest border uses
// border-input (brown-500) for AA non-text contrast (research.md §R2).

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
  /** Rendered at the end of the label row, e.g. "Forgot password?". */
  labelAside?: ReactNode;
};

export function TextField({ label, error, hint, labelAside, id, className, ...rest }: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between">
        <label htmlFor={inputId} className="text-label text-fg-1">
          {label}
        </label>
        {labelAside}
      </div>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className="h-field w-full px-field-x rounded-md border-[length:var(--border-w)] border-border-input bg-surface-1 text-body text-fg-1 transition duration-120 placeholder:text-fg-2 hover:border-outline focus:border-outline focus:shadow-focus focus:outline-none aria-invalid:border-danger-fg disabled:bg-surface-2 disabled:cursor-not-allowed"
        {...rest}
      />
      {message ? (
        <span id={messageId} className={cn("text-small", error ? "text-danger-fg" : "text-fg-2")}>
          {message}
        </span>
      ) : null}
    </div>
  );
}
