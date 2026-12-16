"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Instrument controls. Paper keys, hairline bezels, no soft blur-pills.
 */
const buttonVariants = cva(
  "inline-flex cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold tracking-[-0.01em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-45 motion-safe:active:translate-y-px",
  {
    variants: {
      variant: {
        primary:
          "border border-paper bg-paper text-ink shadow-[3px_3px_0_0_var(--color-brand)] hover:border-brand hover:bg-brand hover:text-ink hover:shadow-[5px_5px_0_0_var(--color-paper)]",
        secondary:
          "border border-border-strong bg-surface text-fg hover:border-brand/60 hover:bg-bg-elevated",
        outline:
          "border border-border-strong bg-transparent text-fg hover:border-brand/60 hover:bg-surface",
        ghost: "text-muted hover:bg-surface hover:text-fg",
        inverse:
          "border border-paper/20 bg-paper/[0.06] text-paper hover:border-paper/45 hover:bg-paper/10",
        danger:
          "border border-critical bg-critical text-ink shadow-[3px_3px_0_0_rgb(0_0_0_/_0.3)] hover:brightness-110",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4",
        lg: "h-12 px-6 text-sm",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { buttonVariants };
