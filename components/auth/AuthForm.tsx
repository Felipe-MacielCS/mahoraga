"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { type AuthFormState, signIn, signInWithGoogle, signUp } from "@/app/actions/auth";
import { AuthPanel } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Divider } from "@/components/ui/Divider";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/TextField";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { errorMessages } from "@/lib/auth/messages";

type Mode = "signin" | "signup";

const copy = {
  signin: { eyebrow: "01 / sign in", title: "Welcome back.", submit: "Sign in", busy: "Signing you in…" },
  signup: { eyebrow: "01 / create account", title: "Start adapting.", submit: "Create account", busy: "Creating your account…" },
} as const;

// LoginForm from design/screens.jsx (LoginVariants), in sign-in
// and sign-up modes. While an action runs, the wheel replaces the form.
export function AuthForm() {
  const [mode, setMode] = useState<Mode>("signin");
  const [signInState, signInAction, signingIn] = useActionState<AuthFormState, FormData>(signIn, null);
  const [signUpState, signUpAction, signingUp] = useActionState<AuthFormState, FormData>(signUp, null);
  const [, googleAction, connectingGoogle] = useActionState(signInWithGoogle, null);

  const signup = mode === "signup";
  const state = signup ? signUpState : signInState;
  const text = copy[mode];

  if (signingIn || signingUp || connectingGoogle) {
    const status = connectingGoogle ? "Connecting to Google…" : text.busy;
    return (
      <div className="flex w-full max-w-form flex-col items-start gap-5">
        <WheelLoader size={64} label={status} />
        <span className="whitespace-nowrap font-mono text-mono text-fg-2">{status}</span>
      </div>
    );
  }

  const fieldError = (field: "email" | "password") =>
    state?.field === field ? errorMessages[state.code] : undefined;
  const formError = state && !state.field ? errorMessages[state.code] : undefined;

  return (
    <AuthPanel eyebrow={text.eyebrow} title={text.title}>
      {/* Google gets its own form: inside the email form it was the first submit
          button, so pressing Enter in a field started Google sign-in. */}
      <div className="flex flex-col gap-5">
        <form action={googleAction}>
          <Button type="submit" variant="secondary" size="lg" block icon={<GoogleMark />}>
            Continue with Google
          </Button>
        </form>
        <Divider label="or" />
      </div>
      <form action={signup ? signUpAction : signInAction} noValidate className="flex flex-col gap-5">
        <TextField
          key={`${mode}-email-${state?.email ?? ""}`}
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          defaultValue={state?.email}
          error={fieldError("email")}
        />
        {/* The reset link comes after the field so Tab goes from email straight to password. */}
        <div className="flex flex-col gap-2">
          <TextField
            key={`${mode}-password`}
            label="Password"
            name="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder={signup ? "At least 8 characters" : undefined}
            error={fieldError("password")}
          />
          {signup ? null : (
            <Link href="/reset-password" className="self-end text-label text-fg-accent">
              Forgot password?
            </Link>
          )}
        </div>
        {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
        <Button type="submit" size="lg" block>
          {text.submit}
        </Button>
        <p className="m-0 text-small text-fg-2">
          {signup ? "Already have an account? " : "New to Mahoraga? "}
          <button
            type="button"
            onClick={() => setMode(signup ? "signin" : "signup")}
            className="cursor-pointer border-0 bg-transparent p-0 text-label text-fg-accent"
          >
            {signup ? "Sign in" : "Create an account"}
          </button>
        </p>
      </form>
    </AuthPanel>
  );
}

function GoogleMark() {
  // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG; next/image adds nothing here
  return <img src="/google-g.svg" width={18} height={18} alt="" />;
}
