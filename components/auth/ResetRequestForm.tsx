"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { requestReset, type ResetRequestState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/TextField";
import { errorMessages, RESET_CONFIRMATION } from "@/lib/auth/messages";

export function ResetRequestForm() {
  const [state, action, pending] = useActionState<ResetRequestState, FormData>(requestReset, null);
  const linkInvalid = useSearchParams().get("error") === "link_invalid";
  const failed = state && "code" in state ? state : null;

  return (
    <form action={action} noValidate className="flex flex-col gap-5">
      {linkInvalid && !state ? <FormMessage tone="error">{errorMessages.LINK_INVALID}</FormMessage> : null}
      <TextField
        key={failed?.email ?? "email"}
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        defaultValue={failed?.email}
        error={failed ? errorMessages[failed.code] : undefined}
      />
      {state && "sent" in state ? <FormMessage tone="info">{RESET_CONFIRMATION}</FormMessage> : null}
      <Button type="submit" size="lg" block loading={pending}>
        Send reset link
      </Button>
      <Link href="/" className="text-label text-fg-accent">
        Back to sign in
      </Link>
    </form>
  );
}
