"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function Switch({
  checked,
  onChange,
  className,
  ...props
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange">) {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(e) => {
        props.onClick?.(e);
        if (!e.defaultPrevented) onChange(!checked);
      }}
      className={cn(
        "relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "border-fg bg-fg" : "border-border-strong bg-surface-2",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute left-0 top-0.5 h-4.5 w-4.5 rounded-full bg-surface shadow-[0_1px_2px_rgba(25,21,16,0.28)] transition-transform duration-200",
          checked ? "translate-x-[1.375rem]" : "translate-x-0.5"
        )}
      />
    </button>
  );
}
