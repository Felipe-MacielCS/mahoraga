"use client";

import Link from "next/link";
import { useActionState } from "react";
import { advanceSetup, type FormState } from "@/app/actions/profile";
import { Button, buttonClasses } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { profileMessage } from "@/lib/profile/messages";

// Back, Skip and Next/Finish under a setup step (contracts/routes.md). Skip and
// Next are separate forms, so each submit carries exactly one choice.

type StepFooterProps = {
  step: string;
  backHref: string | null;
  canSkip: boolean;
  isLast: boolean;
};

export function StepFooter({ step, backHref, canSkip, isLast }: StepFooterProps) {
  const [skipState, skip, skipping] = useActionState<FormState, FormData>(advanceSetup.bind(null, step, true), null);
  const [nextState, next, advancing] = useActionState<FormState, FormData>(advanceSetup.bind(null, step, false), null);
  const failure = [nextState, skipState].find((state) => state && !state.ok);
  const busy = skipping || advancing;

  return (
    <div className="flex flex-col gap-3">
      {failure && !failure.ok ? (
        <FormMessage tone="error">
          {failure.code === "NOT_FOUND" ? "Save your contact details first." : profileMessage(failure.code, { label: "This step" })}
        </FormMessage>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        {backHref ? (
          <Link href={backHref} className={buttonClasses("ghost", "md")}>
            Back
          </Link>
        ) : null}
        {canSkip ? (
          <form action={skip}>
            <Button type="submit" variant="secondary" loading={skipping} disabled={busy}>
              Skip
            </Button>
          </form>
        ) : null}
        <form action={next}>
          <Button type="submit" loading={advancing} disabled={busy}>
            {isLast ? "Finish" : "Next"}
          </Button>
        </form>
      </div>
    </div>
  );
}
