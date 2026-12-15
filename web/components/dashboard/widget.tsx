import Link from "next/link";
import { cn } from "@/lib/utils";

/** Titled paper panel used across the dashboard. */
export function Widget({
  title,
  icon: Icon,
  action,
  href,
  className,
  bodyClassName,
  children,
}: {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  href?: string;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("glass card-sheen flex flex-col rounded-2xl", className)}>
      <header className="flex items-center gap-2.5 px-5 pt-5">
        {Icon && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-border bg-bg-elevated">
            <Icon className="h-3.5 w-3.5 text-brand" />
          </span>
        )}
        <h3 className="font-display text-[19px] leading-none tracking-tight text-fg">{title}</h3>
        <div className="ml-auto flex items-center gap-2">
          {action}
          {href && (
            <Link
              href={href}
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-subtle transition-colors hover:text-brand"
            >
              View all →
            </Link>
          )}
        </div>
      </header>
      <div className={cn("flex-1 p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
