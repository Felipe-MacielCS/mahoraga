import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthLayout, AuthPanel } from "@/components/auth/AuthLayout";
import { NewPasswordForm } from "@/components/auth/NewPasswordForm";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { hasOpenResetWindow } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Choose a new password · Mahoraga" };

export default function NewPasswordPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<WheelLoader size={40} label="Loading" />}>
        <ResetWindowGate />
      </Suspense>
    </AuthLayout>
  );
}

// Only someone who just came through a reset link may set a password here;
// being signed in alone is not enough (FR-017).
async function ResetWindowGate() {
  if (!(await hasOpenResetWindow())) redirect("/reset-password?error=link_invalid");
  return (
    <AuthPanel eyebrow="02 / new password" title="Choose a new password.">
      <NewPasswordForm />
    </AuthPanel>
  );
}
