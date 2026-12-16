import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import type { Priority } from "@/lib/types";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase leading-4 tracking-[0.08em]",
  {
    variants: {
      tone: {
        neutral: "border-border bg-surface-2/70 text-muted",
        brand: "border-brand/35 bg-brand/12 text-brand-bright",
        critical: "border-critical/40 bg-critical/12 text-critical",
        high: "border-high/40 bg-high/12 text-high",
        medium: "border-medium/40 bg-medium/12 text-medium",
        low: "border-low/40 bg-low/12 text-low",
        success: "border-success/40 bg-success/12 text-success",
      },
    },
    defaultVariants: { tone: "neutral" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/** Map a task Priority to a Badge tone. */
export function priorityTone(p: Priority): NonNullable<BadgeProps["tone"]> {
  return p; // Priority values map 1:1 onto tones
}
