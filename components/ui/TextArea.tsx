import { type TextareaHTMLAttributes, useId } from "react";
import { cn } from "@/lib/cn";

// Multi-line sibling of TextField: same label, message and border rules
// (border-input rest border for AA non-text contrast).

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  error?: string;
  hint?: string;
  /** Hide the label visually but keep it for screen readers (e.g. list rows). */
  hideLabel?: boolean;
};

export function TextArea({ label, error, hint, hideLabel, id, className, rows = 3, ...rest }: TextAreaProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={inputId} className={cn("text-label text-fg-1", hideLabel && "sr-only")}>
        {label}
      </label>
      <textarea
        id={inputId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className="w-full resize-y px-field-x py-2 rounded-md border-[length:var(--border-w)] border-border-input bg-surface-1 text-body text-fg-1 transition duration-120 placeholder:text-fg-2 hover:border-outline focus:border-outline focus:shadow-focus focus:outline-none aria-invalid:border-danger-fg disabled:bg-surface-2 disabled:cursor-not-allowed"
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
