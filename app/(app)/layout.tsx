import { type ReactNode, Suspense } from "react";
import { ContentWidth } from "@/components/auth/ContentWidth";
import { TopNav } from "@/components/auth/TopNav";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { getCurrentUser } from "@/lib/auth/session";

// Signed-in area. The page content renders inside the session check, so none
// of it is part of the static shell or reaches a signed-out visitor, even if
// proxy.ts were bypassed (FR-018).
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-page">
          <WheelLoader size={40} label="Loading" />
        </div>
      }
    >
      <SessionGate>{children}</SessionGate>
    </Suspense>
  );
}

async function SessionGate({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      {/* Sign-out on every signed-in page (FR-023). */}
      <TopNav email={user.email} />
      <main className="flex-1 px-5 pb-8 pt-6 md:px-8 lg:px-9">
        <ContentWidth>{children}</ContentWidth>
      </main>
    </div>
  );
}
