"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, ExternalLink, LogIn } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { NAV_ITEMS, NAV_GROUPS } from "@/lib/nav";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";
import { authMode } from "@/lib/auth";
import { useAuthSession } from "@/components/providers/auth-provider";
import { LiveClock } from "@/components/ui/live-clock";
import { useStore } from "@/components/providers/demo-store";

export function Sidebar() {
  const pathname = usePathname();
  const { user, isSignedIn } = useAuthSession();
  const { schedule } = useStore();
  const clerkEnabled = authMode() === "clerk";
  const committed = schedule.filter((b) => b.kind === "focus" || b.kind === "event").length;
  const loadPct = Math.min(100, Math.round((committed / 18) * 100));

  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-[272px] lg:flex-col">
      <div className="relative flex flex-1 flex-col overflow-hidden border-r border-paper/10 bg-ink p-4 text-paper">
        <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-30" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -left-24 bottom-24 h-64 w-64 rounded-full bg-brand/[0.10] blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-[3px] bg-ticks opacity-20 [background-size:100%_8px]"
          aria-hidden="true"
        />

        <div className="relative flex items-center justify-between px-2 pb-4 pt-2">
          <Link href="/" aria-label="Pulse home">
            <Logo className="text-paper" />
          </Link>
          <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-paper/30">Ref. 001</span>
        </div>

        {/* Status strip */}
        <div className="relative mb-4 border-y border-paper/10 px-2 py-2.5">
          <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.16em]">
            <span className="inline-flex items-center gap-1.5 text-paper/45">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-2 animate-blink" />
              Local engine
            </span>
            <LiveClock showSeconds className="text-[9px] text-paper/45" />
          </div>
          <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.18em] text-paper/20">
            Timekeeping · risk · scheduling
          </p>
        </div>

        <nav className="relative flex-1 space-y-5 overflow-y-auto px-1 pb-2">
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <p className="px-3 pb-2 font-mono text-[8px] font-medium uppercase tracking-[0.22em] text-paper/50">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((i) => i.group === group.id).map((item) => {
                  const active = pathname === item.href || pathname.startsWith(item.href + "/");
                  const index = NAV_ITEMS.findIndex((n) => n.href === item.href) + 1;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-md px-2.5 py-2 text-[13px] transition-colors",
                        active
                          ? "bg-paper text-ink shadow-[3px_3px_0_0_var(--color-brand)]"
                          : "text-paper/55 hover:bg-paper/[0.05] hover:text-paper"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-active"
                          className="absolute inset-0 rounded-md bg-paper"
                          transition={{ type: "spring", stiffness: 400, damping: 34 }}
                        />
                      )}
                      <span
                        className={cn(
                          "relative z-10 w-5 font-mono text-[8px] tracking-[0.08em]",
                          active ? "text-ink/65" : "text-paper/35 group-hover:text-paper/55"
                        )}
                      >
                        {String(index).padStart(2, "0")}
                      </span>
                      <item.icon
                        className={cn(
                          "relative z-10 h-4 w-4",
                          active ? "text-ink" : "text-paper/45 group-hover:text-paper/75"
                        )}
                      />
                      <span className="relative z-10 font-medium tracking-[-0.01em]">{item.label}</span>
                      {active && (
                        <span className="relative z-10 ml-auto h-1 w-1 rounded-full bg-brand" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Capacity readout */}
        <div className="relative mt-2 border border-paper/10 bg-paper/[0.025] px-3 py-2.5">
          <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.14em]">
            <span className="text-paper/50">Day load</span>
            <span className="text-brand-2">nominal</span>
          </div>
          <div className="mt-2 flex gap-0.5">
            {Array.from({ length: 18 }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-3 flex-1",
                  i < committed
                    ? loadPct > 80
                      ? "bg-brand/80"
                      : "bg-paper/55"
                    : "bg-paper/10"
                )}
              />
            ))}
          </div>
          <p className="mt-1.5 font-mono text-[7px] uppercase tracking-[0.12em] text-paper/45">
            {committed} of 18 blocks committed
          </p>
        </div>

        <div className="relative mt-2 space-y-1 border-t border-paper/10 pt-3">
          {clerkEnabled && isSignedIn ? (
            <div className="flex items-center gap-2.5 rounded-md border border-paper/12 bg-paper/[0.04] px-3 py-2">
              <UserButton />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-paper">{user.name}</p>
                <p className="truncate font-mono text-[8px] uppercase tracking-[0.12em] text-brand-2">
                  Synced workspace
                </p>
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center justify-between gap-2 rounded-md border border-paper/12 bg-paper/[0.04] px-3 py-2.5 text-xs transition hover:border-brand/40 hover:bg-paper/[0.07]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-bright" />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-paper/80">Demo workspace</span>
                  <span className="block truncate font-mono text-[8px] uppercase tracking-[0.1em] text-brand-bright">
                    Sign in to sync
                  </span>
                </span>
              </div>
              <LogIn className="h-3.5 w-3.5 shrink-0 text-paper/40" />
            </Link>
          )}

          <a
            href="https://raghvendrasingh-01.github.io/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-md px-3 py-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-paper/35 transition hover:bg-paper/[0.04] hover:text-paper"
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeft className="h-3 w-3" />
              Portfolio
            </span>
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        </div>
      </div>
    </aside>
  );
}
