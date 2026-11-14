"use client";

import { useActionState } from "react";
import { type AuthFormState, setNewPassword } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/TextField";
import { errorMessages } from "@/lib/auth/messages";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(setNewPassword, null);
  const fieldError = state?.field === "password" ? errorMessages[state.code] : undefined;
  const formError = state && !state.field ? errorMessages[state.code] : undefined;

  return (
    <form action={action} noValidate className="flex flex-col gap-5">
      <TextField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        error={fieldError}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button type="submit" size="lg" block loading={pending}>
        Save password
      </Button>
    </form>
  );
}
