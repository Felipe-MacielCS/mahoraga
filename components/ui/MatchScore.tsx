import { matchLevelWords } from "@/lib/jobs/constants";
import { cn } from "@/lib/cn";

// MatchScore from design/screens.jsx (.mh-score): eight segments, one per
// spoke of the wheel. The level is also in words (FR-015), so color is never
// the only signal; the gold is only ever a fill, never text.

export const segmentsOn = (value: number) => Math.round(Math.max(0, Math.min(100, value)) / 12.5);

export function MatchScore({ value, label, className }: { value: number; label?: string; className?: string }) {
  const clamped = Math.round(Math.max(0, Math.min(100, value)));
  const words = matchLevelWords(clamped);
  const on = segmentsOn(clamped);
  return (
    <span
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={`Match: ${clamped}%, ${words}`}
      className={cn("inline-flex flex-wrap items-center gap-3", className)}
    >
      <span aria-hidden="true" className="font-mono text-label text-fg-1">
        {clamped}%
      </span>
      <span aria-hidden="true" className="inline-flex gap-1">
        {Array.from({ length: 8 }, (_, i) => (
          <span
            key={i}
            data-on={i < on}
            className={cn("h-2 w-3 rounded-sm", i < on ? "bg-brand ring-1 ring-inset ring-outline" : "bg-brown-200")}
          />
        ))}
      </span>
      <span aria-hidden="true" className="text-small text-fg-2">
        {label ? `${words} · ${label}` : words}
      </span>
    </span>
  );
}
