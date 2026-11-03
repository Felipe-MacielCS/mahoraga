import Link from "next/link";
import { cn } from "@/lib/cn";

// Setup progress (contracts/routes.md, Navigation). Gold appears only on the
// current step's marker; labels stay in body text colors (Principle XI).

export type StepState = "done" | "current" | "skipped" | "upcoming";

export type StepItem = {
  key: string;
  label: string;
  state: StepState;
  /** Set for steps the user may open (done, skipped, current). */
  href?: string;
};

export function Stepper({ steps, className }: { steps: StepItem[]; className?: string }) {
  return (
    <nav aria-label="Profile setup steps" className={className}>
      <ol className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
        {steps.map((step, index) => {
          const current = step.state === "current";
          const content = (
            <>
              <span
                aria-hidden
                className={cn(
                  "inline-flex size-control-sm shrink-0 items-center justify-center rounded-pill border-[length:var(--border-w)] text-small",
                  current
                    ? "border-outline bg-brand text-fg-on-gold"
                    : step.state === "upcoming"
                      ? "border-border-subtle bg-surface-1 text-fg-2"
                      : "border-outline bg-surface-2 text-fg-1",
                )}
              >
                {index + 1}
              </span>
              <span className={cn("text-label", step.state === "upcoming" ? "text-fg-2" : "text-fg-1")}>{step.label}</span>
              {step.state === "skipped" ? <span className="text-small text-fg-2">Skipped</span> : null}
            </>
          );
          return (
            <li key={step.key}>
              {step.href && !current ? (
                <Link href={step.href} className="flex items-center gap-2 rounded-md focus-visible:shadow-focus focus-visible:outline-none">
                  {content}
                </Link>
              ) : (
                <span aria-current={current ? "step" : undefined} className="flex items-center gap-2">
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
