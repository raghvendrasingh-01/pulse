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
import { useAuthSession } from "@/components/providers/auth-provider";
import { authMode } from "@/lib/auth";

export function Topbar() {
  const pathname = usePathname();
  const current = NAV_ITEMS.find(
    (i) => pathname === i.href || pathname.startsWith(`${i.href}/`)
  );
  const mode = aiMode();
  const { user, isSignedIn, sessionExpired } = useAuthSession();
  const clerkEnabled = authMode() === "clerk";

  return (
    <header className="sticky top-0 z-20 -mx-4 mb-5 border-b border-border/80 bg-bg/85 px-4 pb-3 pt-3 backdrop-blur-md sm:-mx-6 sm:px-6">
      <div className="flex h-12 items-center gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="truncate font-display text-[26px] leading-none tracking-tight text-fg sm:text-[28px]">
            {current?.label ?? "Pulse"}
          </h1>
          <span className="hidden items-center gap-1.5 rounded-md border border-border bg-surface/80 px-2 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-muted sm:inline-flex">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                mode === "gpt" ? "bg-brand" : "bg-brand-2"
              )}
            />
            {mode === "gpt" ? "AI Live" : "Local Engine"}
          </span>
        </div>

        {sessionExpired && (
          <Link
            href="/login"
            className="hidden items-center gap-1.5 rounded-md border border-high/40 bg-high/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-high sm:inline-flex"
          >
            <AlertTriangle className="h-3 w-3" />
            Session expired · Sign in
          </Link>
        )}

        <button
          type="button"
          onClick={openCommandBar}
          className="ml-auto hidden h-10 items-center gap-2 rounded-xl border border-border bg-surface/75 px-3 text-sm text-subtle transition hover:border-fg hover:text-muted md:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="w-40 text-left text-xs lg:w-52">Jump, add task, or ask AI…</span>
          <kbd className="ml-1 rounded-md border border-border bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-subtle">
            ⌘K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <NotificationCenter />

          <Link
            href="/tasks?new=1"
            className={cn(buttonVariants({ size: "sm" }), "hidden h-10 sm:inline-flex")}
          >
            <Plus className="h-4 w-4" />
            New task
          </Link>

          {clerkEnabled && isSignedIn ? (
            <div className="flex h-9 w-9 items-center justify-center">
              <UserButton />
            </div>
          ) : (
            <Link
              href="/login"
              className="grid h-9 w-9 place-items-center rounded-full border border-fg bg-ink font-display text-sm italic text-bg transition hover:border-brand hover:bg-brand"
              title={`${user.name} (Demo Workspace)`}
              aria-label={`${user.name} — open account`}
            >
              {user.initials}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
