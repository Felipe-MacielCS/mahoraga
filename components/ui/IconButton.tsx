import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { type ButtonSize, type ButtonVariant, buttonClasses } from "./Button";

const squares: Record<ButtonSize, string> = {
  sm: "w-control-sm",
  md: "w-control",
  lg: "w-control-lg",
};

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: ReactNode;
  /** Accessible name and tooltip; required because the button has no text. */
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function IconButton({ icon, label, variant = "ghost", size = "md", type = "button", className, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(buttonClasses(variant, size), "px-0", squares[size], className)}
      {...rest}
    >
      {icon}
    </button>
  );
}
