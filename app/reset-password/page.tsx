import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout, AuthPanel } from "@/components/auth/AuthLayout";
import { ResetRequestForm } from "@/components/auth/ResetRequestForm";

export const metadata: Metadata = { title: "Reset your password · Mahoraga" };

// The design has no reset screen; it reuses the LoginEdge frame.
export default function ResetPasswordPage() {
  return (
    <AuthLayout>
      <AuthPanel eyebrow="02 / reset password" title="Reset your password.">
        {/* Reads ?error= from the URL, so it renders at request time. */}
        <Suspense fallback={null}>
          <ResetRequestForm />
        </Suspense>
      </AuthPanel>
    </AuthLayout>
  );
}
