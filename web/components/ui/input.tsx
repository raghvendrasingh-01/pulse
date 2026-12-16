"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const base =
  "w-full rounded-xl border border-border bg-bg-elevated px-3 py-2 text-sm text-fg shadow-[inset_0_1px_2px_rgb(0_0_0_/_0.35)] placeholder:text-subtle transition-colors focus:border-brand/70 focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-50";

const selectChevron =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%238B867C' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";

interface FieldContextValue {
  id: string;
  describedBy?: string;
}

const FieldContext = React.createContext<FieldContextValue | null>(null);

function useFieldControl(providedId?: string, providedDescribedBy?: string) {
  const ctx = React.useContext(FieldContext);
  return {
    id: providedId ?? ctx?.id,
    "aria-describedby": providedDescribedBy ?? ctx?.describedBy,
  };
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, id, "aria-describedby": describedBy, ...props }, ref) => {
    const field = useFieldControl(id, describedBy);
    return <input ref={ref} {...field} className={cn(base, className)} {...props} />;
  }
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, id, "aria-describedby": describedBy, ...props }, ref) => {
    const field = useFieldControl(id, describedBy);
    return (
      <textarea
        ref={ref}
        {...field}
        className={cn(base, "min-h-20 resize-none", className)}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, style, id, "aria-describedby": describedBy, ...props }, ref) => {
    const field = useFieldControl(id, describedBy);
    return (
      <select
        ref={ref}
        {...field}
        style={{
          backgroundImage: selectChevron,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "right 0.75rem center",
          backgroundSize: "16px 16px",
          ...style,
        }}
        className={cn(base, "cursor-pointer appearance-none pr-9", className)}
        {...props}
      >
        {children}
      </select>
    );
  }
);
Select.displayName = "Select";

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  const autoId = React.useId();
  const hintId = React.useId();
  const id = htmlFor ?? autoId;
  const complexLabel = React.isValidElement(label);
  const labelClass =
    "mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-muted";

  return (
    <div className={cn("block", className)}>
      {complexLabel ? (
        <div className={labelClass}>{label}</div>
      ) : (
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
      )}
      <FieldContext.Provider value={{ id, describedBy: hint ? hintId : undefined }}>
        {children}
      </FieldContext.Provider>
      {hint && (
        <div id={hintId} className="mt-1 block text-[11px] text-subtle">
          {hint}
        </div>
      )}
    </div>
  );
}
