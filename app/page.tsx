import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { NoticeToast } from "@/components/auth/NoticeToast";

// Landing page: sign in or create an account (LoginEdge).
export default function LandingPage() {
  return (
    <AuthLayout>
      <AuthForm />
      <Suspense fallback={null}>
        <NoticeToast />
      </Suspense>
    </AuthLayout>
  );
}
