"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard,
  ListChecks,
  Sparkles,
  Flame,
  BarChart3,
  LayoutGrid,
  X,
} from "lucide-react";
import { NAV_ITEMS } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/planner", label: "Planner", icon: Sparkles },
  { href: "/habits", label: "Habits", icon: Flame },
  { href: "/analytics", label: "Stats", icon: BarChart3 },
];

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const moreActive = !ITEMS.some(
    (i) => pathname === i.href || pathname.startsWith(`${i.href}/`)
  );

  React.useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => closeRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      previous?.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 lg:hidden" aria-label="Primary">
      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-30 cursor-default bg-black/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="All sections"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-3 bottom-[5.5rem] z-40 border border-paper/12 bg-ink p-3 text-paper shadow-[0_30px_80px_-20px_#000]"
            >
              <div className="flex items-center justify-between border-b border-paper/10 px-1 pb-2.5">
                <p className="font-mono text-[8px] font-semibold uppercase tracking-[0.18em] text-paper/50">
                  All sections
                </p>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close navigation menu"
                  className="grid h-8 w-8 place-items-center text-paper/60 transition hover:text-paper"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-px bg-paper/10">
                {NAV_ITEMS.map((item, i) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex min-h-[4.4rem] flex-col justify-between bg-ink p-2.5 transition-colors",
                        active ? "bg-paper text-ink" : "text-paper/60 hover:bg-paper/[0.05] hover:text-paper"
                      )}
                    >
                      <span className="flex items-center justify-between">
                        <item.icon className={cn("h-4 w-4", active ? "text-brand-ink" : "text-paper/40")} />
                        <span
                          className={cn(
                            "font-mono text-[7px] tracking-[0.1em]",
                            active ? "text-ink/45" : "text-paper/40"
                          )}
                        >
                          0{i + 1}
                        </span>
                      </span>
                      <span className="font-mono text-[8px] uppercase leading-tight tracking-[0.06em]">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="relative mx-3 mb-3 flex items-center justify-around border border-paper/12 bg-ink/95 px-1 py-2 text-paper shadow-[0_20px_50px_-16px_#000] backdrop-blur-xl">
        {ITEMS.map((item, i) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-1 px-1 py-1.5 font-mono text-[8px] uppercase tracking-[0.06em] transition-colors",
                active ? "bg-paper text-ink" : "text-paper/45 hover:text-paper"
              )}
            >
              <item.icon className={cn("h-4 w-4", active ? "text-brand-ink" : "")} />
              {item.label}
              {active && (
                <span className="absolute -top-[9px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-brand" />
              )}
              <span
                className={cn(
                  "absolute right-1 top-1 font-mono text-[6px] tracking-[0.08em]",
                  active ? "text-ink/30" : "text-paper/40"
                )}
              >
                0{i + 1}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen((s) => !s)}
          aria-expanded={open}
          aria-label="Open all sections"
          className={cn(
            "relative flex flex-1 flex-col items-center gap-1 px-1 py-1.5 font-mono text-[8px] uppercase tracking-[0.06em] transition-colors",
            moreActive || open ? "bg-paper text-ink" : "text-paper/45 hover:text-paper"
          )}
        >
          <LayoutGrid className={cn("h-4 w-4", moreActive || open ? "text-brand-ink" : "")} />
          More
          {(moreActive || open) && (
            <span className="absolute -top-[9px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-brand" />
          )}
        </button>
      </div>
    </nav>
  );
}
