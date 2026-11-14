import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { WheelLoader } from "./WheelLoader";

// Mirrors .mh-btn* in design/styles.css.

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border-[length:var(--border-w)] border-outline text-button cursor-pointer transition duration-120 focus-visible:outline-none focus-visible:shadow-focus disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:translate-y-0 [&_svg]:size-icon [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-fg-on-gold shadow-ledge-sm hover:bg-brand-hover active:bg-brand-pressed active:translate-y-press active:shadow-none",
  secondary: "bg-surface-1 text-fg-1 shadow-ledge-sm hover:bg-surface-2 active:translate-y-press active:shadow-none",
  ghost: "border-transparent bg-transparent text-fg-1 hover:bg-surface-2 active:bg-surface-3",
  danger: "bg-surface-1 text-danger-fg border-danger-fg hover:bg-danger-bg",
};

export const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-control-sm px-3 text-small rounded-btn-sm",
  md: "h-control px-btn-x",
  lg: "h-control-lg px-5 text-body",
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
};

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", block = false) {
  return cn(base, variants[variant], buttonSizes[size], block && "w-full");
}

export function Button({
  variant = "primary",
  size = "md",
  block,
  icon,
  iconRight,
  loading,
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonClasses(variant, size, block), className)}
      {...rest}
    >
      {loading ? <WheelLoader size={18} label="Working" /> : icon}
      {children}
      {iconRight}
    </button>
  );
}
