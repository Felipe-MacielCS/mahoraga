import { SETUP_STEPS } from "@/db/schema";

// Setup progress rules (data-model.md "State: setup progress"). Pure, so the
// pages, the advanceSetup action and the tests share one definition.
// - The reached step (profiles.setup_step) only moves forward.
// - Skip adds the step to skipped_steps; Next removes it. Contact can't be skipped.
// - Steps up to the reached one can be visited; later ones can't.

export const STEPS = SETUP_STEPS;
export type StepName = (typeof STEPS)[number];

export type SetupProgress = { setupStep: string; skippedSteps: string[] };

const labels: Record<StepName, string> = {
  contact: "Contact",
  experience: "Experience",
  education: "Education",
  projects: "Projects",
  skills: "Skills",
  transcript: "Transcript",
};

export function isStep(value: string): value is StepName {
  return (STEPS as readonly string[]).includes(value);
}

export function stepLabel(step: StepName): string {
  return labels[step];
}

/** The step's position; an unknown stored value counts as contact. */
function indexOf(step: string): number {
  return Math.max(0, (STEPS as readonly string[]).indexOf(step));
}

export function nextStep(step: StepName): StepName | null {
  return STEPS[indexOf(step) + 1] ?? null;
}

export function previousStep(step: StepName): StepName | null {
  const index = indexOf(step);
  return index > 0 ? STEPS[index - 1] : null;
}

/** Whether `step` may be opened when `reached` is the furthest step reached. */
export function canVisit(step: StepName, reached: string): boolean {
  return indexOf(step) <= indexOf(reached);
}

/**
 * Progress after leaving `from` with Next (`skipped` false) or Skip (true).
 * Throws for contact with Skip and for a step not reached yet; callers check
 * those first and treat them as NOT_FOUND.
 */
export function advance(progress: SetupProgress, from: StepName, skipped: boolean): SetupProgress {
  if (skipped && from === "contact") throw new Error("contact can't be skipped");
  if (!canVisit(from, progress.setupStep)) throw new Error("step not reached yet");

  const after = nextStep(from) ?? from;
  const setupStep = indexOf(after) > indexOf(progress.setupStep) ? after : progress.setupStep;
  const others = progress.skippedSteps.filter((step) => step !== from);
  const skippedSteps = STEPS.filter((step) => others.includes(step) || (skipped && step === from));
  return { setupStep, skippedSteps };
}
