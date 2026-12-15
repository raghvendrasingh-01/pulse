"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold tracking-[-0.01em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50 motion-safe:active:translate-x-0 motion-safe:active:translate-y-0 motion-safe:active:shadow-none",
  {
    variants: {
      variant: {
        primary:
          "border border-fg bg-fg text-bg shadow-[3px_3px_0_0_var(--color-brand)] motion-safe:hover:-translate-x-0.5 motion-safe:hover:-translate-y-0.5 hover:border-brand hover:bg-brand hover:text-white hover:shadow-[5px_5px_0_0_var(--color-fg)]",
        secondary:
          "border border-border-strong bg-surface text-fg shadow-[inset_0_1px_0_rgb(255_255_255_/_0.75)] hover:border-fg hover:bg-bg-elevated",
        outline:
          "border border-border-strong bg-transparent text-fg hover:border-fg hover:bg-surface",
        ghost: "text-muted hover:bg-surface hover:text-fg",
        inverse:
          "border border-bg/20 bg-bg/[0.06] text-bg hover:border-bg/45 hover:bg-bg/10",
        danger:
          "border border-critical bg-critical text-white shadow-[3px_3px_0_0_rgb(25_21_16_/_0.22)] hover:brightness-95",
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
