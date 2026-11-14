import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type FormMessageProps = {
  tone: "error" | "info";
  children: ReactNode;
  className?: string;
};

export function FormMessage({ tone, children, className }: FormMessageProps) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn("m-0 text-small", tone === "error" ? "text-danger-fg" : "text-fg-2", className)}
    >
      {children}
    </p>
  );
}
