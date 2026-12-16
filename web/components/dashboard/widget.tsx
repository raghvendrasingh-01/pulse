import Link from "next/link";
import { cn } from "@/lib/utils";

/** Titled instrument panel used across the dashboard. */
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
    <section
      className={cn(
        "glass card-sheen relative flex flex-col overflow-hidden rounded-2xl",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-7 w-7 border-b border-l border-paper/[0.08]"
      />
      <header className="flex items-center gap-2.5 px-4 pb-2 pt-4 sm:px-5 sm:pt-5">
        {Icon && (
          <span className="grid h-7 w-7 shrink-0 place-items-center border border-paper/10 bg-paper/[0.03]">
            <Icon className="h-3.5 w-3.5 text-brand" />
          </span>
        )}
        <h3 className="font-display text-[19px] leading-none tracking-tight text-fg">{title}</h3>
        <div className="ml-auto flex items-center gap-2">
          {action}
          {href && (
            <Link
              href={href}
              className="font-mono text-[8px] uppercase tracking-[0.14em] text-subtle transition-colors hover:text-brand"
            >
              Open →
            </Link>
          )}
        </div>
      </header>
      <div className={cn("flex-1 p-4 pt-2.5 sm:p-5 sm:pt-2.5", bodyClassName)}>{children}</div>
    </section>
  );
}
