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

export function Sidebar() {
  const pathname = usePathname();
  const { user, isSignedIn } = useAuthSession();
  const clerkEnabled = authMode() === "clerk";

  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
      <div className="relative flex flex-1 flex-col overflow-hidden border-r border-ink bg-ink p-4 text-bg">
        <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-50" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -left-20 bottom-10 h-64 w-64 rounded-full bg-brand/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center justify-between px-2 pb-4 pt-2">
          <Link href="/" aria-label="Pulse home">
            <Logo className="text-bg" />
          </Link>
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-bg/35">№ 04</span>
        </div>

        <div className="relative mb-4 border-y border-bg/10 px-2 py-2 font-mono text-[9px] uppercase tracking-[0.2em] text-bg/40">
          The Daily Edition
        </div>

        <nav className="relative flex-1 space-y-5 overflow-y-auto px-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <p className="px-3 pb-2 font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-bg/35">
                {group.label}
              </p>
              <div className="space-y-1">
                {NAV_ITEMS.filter((i) => i.group === group.id).map((item) => {
                  const active = pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                        active ? "text-ink" : "text-bg/60 hover:bg-bg/[0.06] hover:text-bg"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-active"
                          className="absolute inset-0 rounded-xl bg-bg shadow-[3px_3px_0_0_var(--color-brand)]"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        />
                      )}
                      <item.icon
                        className={cn(
                          "relative z-10 h-4.5 w-4.5",
                          active ? "text-brand" : "text-bg/45 group-hover:text-bg/80"
                        )}
                      />
                      <span className="relative z-10 font-medium tracking-[-0.01em]">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="relative mt-3 space-y-2 border-t border-bg/10 pt-3">
          {clerkEnabled && isSignedIn ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-bg/12 bg-bg/[0.055] px-3 py-2">
              <UserButton />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-bg">{user.name}</p>
                <p className="truncate font-mono text-[9px] uppercase tracking-[0.12em] text-[#7BDCB5]">
                  Synced Workspace
                </p>
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center justify-between gap-2 rounded-xl border border-bg/12 bg-bg/[0.055] px-3 py-2.5 text-xs transition hover:border-brand-bright/40 hover:bg-bg/[0.09]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-brand-bright" />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-bg/85">Demo workspace</span>
                  <span className="block truncate font-mono text-[9px] uppercase tracking-[0.1em] text-brand-bright">
                    Sign in to sync
                  </span>
                </span>
              </div>
              <LogIn className="h-3.5 w-3.5 shrink-0 text-bg/45" />
            </Link>
          )}

          <a
            href="https://raghvendrasingh-01.github.io/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs text-bg/45 transition hover:bg-bg/[0.06] hover:text-bg"
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Portfolio
            </span>
            <ExternalLink className="h-3 w-3 opacity-70" />
          </a>
        </div>
      </div>
    </aside>
  );
}
