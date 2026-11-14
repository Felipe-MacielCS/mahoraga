"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";

// A sample resume that builds itself in eight steps, one per spoke of the
// wheel: header, role, three typed bullets, skills, keyword highlights, score.
// The person and job are made up; this is an illustration, not user data.

type Part = { text: string; keyword?: boolean };

const BULLETS: ReadonlyArray<ReadonlyArray<Part>> = [
  [{ text: "Built a " }, { text: "design system", keyword: true }, { text: " used by six product teams across web and mobile." }],
  [{ text: "Ran " }, { text: "user research", keyword: true }, { text: " with 40 customers to reshape onboarding." }],
  [{ text: "Shipped " }, { text: "prototypes", keyword: true }, { text: " in Figma that cut review cycles from three weeks to one." }],
];

const SKILLS: ReadonlyArray<{ name: string; match: boolean }> = [
  { name: "Figma", match: false },
  { name: "Design systems", match: true },
  { name: "Prototyping", match: true },
  { name: "User research", match: true },
  { name: "Accessibility", match: false },
];

const STEPS = [
  "Reading the job description",
  "Picking your relevant experience",
  "Rewriting bullets",
  "Rewriting bullets",
  "Rewriting bullets",
  "Matching skills",
  "Highlighting keywords",
  "Ready to export",
];
const SCORES = [31, 38, 46, 55, 63, 71, 79, 86, 92];

const FIRST_BULLET_STEP = 3;
const TYPE_MS = 18;
const STEP_MS = 700;
const HOLD_MS = 3500;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const length = (parts: ReadonlyArray<Part>) => parts.reduce((n, p) => n + p.text.length, 0);

// Advances one step at a time; bullet steps wait until their text is typed.
// After the last step it holds, then clears and starts over. With reduced
// motion it shows the finished resume and stays still.
function useBuild() {
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(0);
  const reduced = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );

  const bullet = BULLETS[step - FIRST_BULLET_STEP];

  useEffect(() => {
    if (reduced) return;
    let id: ReturnType<typeof setTimeout>;
    if (bullet && typed < length(bullet)) id = setTimeout(() => setTyped(typed + 1), TYPE_MS);
    else if (step < STEPS.length)
      id = setTimeout(() => {
        setStep(step + 1);
        setTyped(0);
      }, STEP_MS);
    else id = setTimeout(() => setStep(0), HOLD_MS);
    return () => clearTimeout(id);
  }, [reduced, step, typed, bullet]);

  return reduced ? { step: STEPS.length, typed: 0 } : { step, typed };
}

const reveal = (shown: boolean) =>
  cn("transition duration-420 ease-out", shown ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0");

function BulletText({ parts, chars, highlight }: { parts: ReadonlyArray<Part>; chars: number; highlight: boolean }) {
  let left = chars;
  return parts.map((part, i) => {
    const text = part.text.slice(0, Math.max(0, left));
    left -= part.text.length;
    if (!part.keyword) return <span key={i}>{text}</span>;
    return (
      <span
        key={i}
        className={cn("rounded-sm transition-colors duration-420", highlight ? "bg-brand-light text-fg-1" : "bg-transparent")}
      >
        {text}
      </span>
    );
  });
}

export function AuthShowcase() {
  const { step, typed } = useBuild();
  const done = step >= STEPS.length;
  const highlight = step >= 7;

  return (
    <div className="flex w-full max-w-reading flex-col gap-5" aria-hidden>
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-label">{step === 0 ? "Starting" : STEPS[step - 1]}</span>
          <span className="font-mono text-mono text-fg-accent">{SCORES[step]}% match</span>
        </div>
        <div className="flex gap-1">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={cn("h-2 flex-1 rounded-pill transition-colors duration-420", i < step ? "bg-brand" : "bg-brown-200")}
            />
          ))}
        </div>
        <span className="font-mono text-mono text-fg-2">
          adapting to linear · {step}/{STEPS.length}
        </span>
      </div>

      <article className="flex flex-col gap-5 rounded-lg border border-outline bg-surface-1 p-6 shadow-ledge-md">
        <header className={cn("flex flex-col gap-1", reveal(step >= 1))}>
          <span className="text-h3">Alex Rivera</span>
          <span className="text-small text-fg-2">Product designer · alex@example.com · Lisbon</span>
        </header>

        <section className="flex flex-col gap-3 border-t border-border-subtle pt-5">
          <div className={cn("flex flex-col gap-1", reveal(step >= 2))}>
            <span className="text-caption uppercase text-fg-2">Experience</span>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-label">Senior designer · Northwind</span>
              <span className="font-mono text-mono text-fg-2">2022 – now</span>
            </div>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {BULLETS.map((parts, i) => {
              const at = FIRST_BULLET_STEP + i;
              const chars = done || step > at ? length(parts) : step === at ? typed : 0;
              return (
                <li key={i} className={cn("flex gap-2 text-small text-fg-2", reveal(step >= at))}>
                  <span className="mt-2 size-1 shrink-0 rounded-pill bg-brand" />
                  {/* The invisible full line reserves the height, so the card never jumps while typing. */}
                  <span className="grid">
                    <span className="invisible col-start-1 row-start-1">{parts.map((p) => p.text).join("")}</span>
                    <span className="col-start-1 row-start-1">
                      <BulletText parts={parts} chars={chars} highlight={highlight} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className={cn("flex flex-col gap-3 border-t border-border-subtle pt-5", reveal(step >= 6))}>
          <span className="text-caption uppercase text-fg-2">Skills</span>
          <div className="flex flex-wrap gap-2">
            {SKILLS.map(({ name, match }) => (
              <span
                key={name}
                className={cn(
                  "rounded-pill border px-3 py-1 text-small transition-colors duration-420",
                  match && highlight ? "border-outline bg-brand-light text-fg-1" : "border-border-subtle text-fg-2",
                )}
              >
                {name}
              </span>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
