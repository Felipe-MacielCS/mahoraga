import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { WheelMark } from "@/components/ui/WheelMark";
import { AuthShowcase } from "./AuthShowcase";

// Split frame, adapted from LoginEdge in design/screens.jsx (LoginVariants).
// The right half is the LoginEdge column: logo, left-aligned form, terms note,
// and the slow-turning wheel just past the form's right edge, cropped by the
// page edge. From lg up, the left half is a cream panel where a sample resume
// builds itself; below lg only the form half shows. The form comes first in
// the DOM so keyboard and screen reader order starts there. Page background is
// white (Constitution XI).
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-page lg:grid-cols-2">
      <div className="flex flex-col overflow-hidden px-5 py-6 md:px-8 lg:px-9">
        <header>
          <Logo />
        </header>
        <main className="flex flex-1 items-center py-7">
          <div className="relative w-full max-w-form">
            {children}
            {/* Anchored to the form so it sits close beside it at every width; only from xl, where there is room. */}
            <span className="pointer-events-none absolute left-full top-1/2 ml-5 hidden size-watermark -translate-y-1/2 opacity-30 xl:block">
              <WheelMark size={760} className="size-watermark animate-wheel-slow" />
            </span>
          </div>
        </main>
        <p className="m-0 text-fine text-fg-2">By continuing you agree to the Terms and Privacy Policy.</p>
      </div>
      <aside className="hidden items-center justify-center border-r border-border-subtle bg-surface-2 px-9 py-7 lg:order-first lg:flex">
        <AuthShowcase />
      </aside>
    </div>
  );
}

type AuthPanelProps = {
  eyebrow: string;
  title: string;
  children: ReactNode;
};

// The form column: mono eyebrow, display heading, then the form.
export function AuthPanel({ eyebrow, title, children }: AuthPanelProps) {
  return (
    <div className="flex w-full max-w-form flex-col gap-6">
      <div className="flex flex-col gap-3">
        <span className="font-mono text-mono text-fg-accent">{eyebrow}</span>
        <h1 className="m-0 text-h1 text-balance">{title}</h1>
      </div>
      {children}
    </div>
  );
}
