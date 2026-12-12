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
      <div className="glass-strong m-3 flex flex-1 flex-col rounded-2xl p-3">
        <div className="px-2 py-3">
          <Link href="/">
            <Logo />
          </Link>
        </div>

        <nav className="mt-2 flex-1 space-y-5 overflow-y-auto px-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-subtle">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((i) => i.group === group.id).map((item) => {
                  const active = pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                        active ? "text-fg" : "text-muted hover:text-fg"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-active"
                          className="absolute inset-0 rounded-xl border border-brand/40 bg-brand/15"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        />
                      )}
                      <item.icon className={cn("relative z-10 h-4.5 w-4.5", active && "text-brand")} />
                      <span className="relative z-10 font-medium">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {clerkEnabled && isSignedIn ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-bg-elevated px-3 py-2">
              <UserButton />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-fg">{user.name}</p>
                <p className="truncate text-[10px] text-low">Synced Workspace</p>
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2 text-xs transition hover:border-brand/40 hover:bg-surface-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-brand-2" />
                <span className="truncate font-medium text-muted">
                  Demo Workspace • <span className="text-brand-2">Sign In to Sync</span>
                </span>
              </div>
              <LogIn className="h-3.5 w-3.5 shrink-0 text-subtle" />
            </Link>
          )}

          <a
            href="https://raghvendrasingh-01.github.io/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs text-subtle transition hover:bg-surface-2 hover:text-fg"
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Portfolio
            </span>
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        </div>
      </div>
    </aside>
  );
}
