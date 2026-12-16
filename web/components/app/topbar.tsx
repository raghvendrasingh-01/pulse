"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Plus, AlertTriangle } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { NAV_ITEMS } from "@/lib/nav";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { aiMode } from "@/lib/ai/adapter";
import { NotificationCenter } from "./notification-center";
import { openCommandBar } from "./command-bar";
import { Logo } from "./logo";
import { LiveClock } from "@/components/ui/live-clock";
import { useAuthSession } from "@/components/providers/auth-provider";
import { authMode } from "@/lib/auth";

export function Topbar() {
  const pathname = usePathname();
  const current = NAV_ITEMS.find(
    (i) => pathname === i.href || pathname.startsWith(`${i.href}/`)
  );
  const index = Math.max(1, NAV_ITEMS.findIndex((i) => i.href === current?.href) + 1);
  const mode = aiMode();
  const { user, isSignedIn, sessionExpired } = useAuthSession();
  const clerkEnabled = authMode() === "clerk";

  return (
    <header className="sticky top-0 z-20 -mx-4 mb-5 border-b border-paper/10 bg-bg/80 px-4 pb-2.5 pt-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6">
      <div className="flex h-12 items-center gap-3">
        <Link href="/" className="lg:hidden" aria-label="Pulse home">
          <Logo showWord={false} className="text-paper" />
        </Link>

        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.18em] text-subtle">
              <span className="text-brand">§ {String(index).padStart(2, "0")}</span>
              <span className="hidden text-paper/45 xl:inline">/</span>
              <span className="hidden text-paper/55 xl:inline">Pulse OS</span>
            </div>
            <h1 className="mt-0.5 truncate font-display text-[clamp(1.35rem,2.4vw,1.7rem)] leading-none tracking-tight text-fg">
              {current?.label ?? "Pulse"}
            </h1>
          </div>
          <span className="hidden items-center gap-1.5 border border-paper/10 bg-paper/[0.025] px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-paper/60 xl:inline-flex">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                mode === "gpt" ? "bg-brand animate-blink" : "bg-brand-2"
              )}
            />
            {mode === "gpt" ? "AI live" : "Local engine"}
          </span>
        </div>

        {sessionExpired && (
          <Link
            href="/login"
            className="hidden items-center gap-1.5 border border-high/40 bg-high/10 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-high sm:inline-flex"
          >
            <AlertTriangle className="h-3 w-3" />
            Session expired · sign in
          </Link>
        )}

        <button
          type="button"
          onClick={openCommandBar}
          className="ml-auto hidden h-9 w-[280px] items-center gap-2 border border-paper/12 bg-paper/[0.03] px-3 text-sm text-subtle transition hover:border-brand/40 hover:text-muted xl:flex xl:w-[340px]"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left font-mono text-[10px] uppercase tracking-[0.08em]">
            Jump, add task, ask
          </span>
          <kbd className="border border-paper/12 bg-bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-subtle">
            ⌘K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <button
            type="button"
            onClick={openCommandBar}
            aria-label="Open command palette"
            className="grid h-9 w-9 place-items-center border border-paper/12 bg-paper/[0.03] text-paper/55 transition hover:border-brand/40 hover:text-paper xl:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          <LiveClock
            showSeconds
            className="hidden border border-paper/10 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-paper/60 xl:inline-flex"
          />

          <NotificationCenter />

          <Link
            href="/tasks?new=1"
            className={cn(
              buttonVariants({ size: "sm" }),
              "hidden h-9 border-paper bg-paper text-ink shadow-[2px_2px_0_0_var(--color-brand)] sm:inline-flex",
              pathname === "/tasks" && "sm:hidden"
            )}
          >
            <Plus className="h-3.5 w-3.5" />
            New task
          </Link>

          {clerkEnabled && isSignedIn ? (
            <div className="flex h-9 w-9 items-center justify-center">
              <UserButton />
            </div>
          ) : (
            <Link
              href="/login"
              className="grid h-9 w-9 place-items-center border border-paper/20 bg-ink font-mono text-[11px] font-semibold text-paper transition hover:border-brand hover:bg-brand hover:text-ink"
              title={`${user.name} (Demo Workspace)`}
              aria-label={`${user.initials} — ${user.name} (Demo Workspace), open account`}
            >
              {user.initials}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
