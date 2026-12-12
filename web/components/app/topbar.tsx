"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Sparkles, Plus, AlertTriangle } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { NAV_ITEMS } from "@/lib/nav";
import { Button } from "@/components/ui/button";
import { aiMode } from "@/lib/ai/adapter";
import { NotificationCenter } from "./notification-center";
import { openCommandBar } from "./command-bar";
import { useAuthSession } from "@/components/providers/auth-provider";
import { authMode } from "@/lib/auth";

export function Topbar() {
  const pathname = usePathname();
  const current = NAV_ITEMS.find((i) => pathname.startsWith(i.href));
  const mode = aiMode();
  const { user, isSignedIn, sessionExpired } = useAuthSession();
  const clerkEnabled = authMode() === "clerk";

  return (
    <header className="sticky top-0 z-20 -mx-4 mb-4 px-4 pt-3 sm:-mx-6 sm:px-6">
      <div className="glass flex h-14 items-center gap-3 rounded-2xl px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="font-display text-sm font-semibold text-fg sm:text-base">
            {current?.label ?? "Dashboard"}
          </h1>
          <span className="hidden items-center gap-1 rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand-2 sm:inline-flex">
            <Sparkles className="h-3 w-3" />
            {mode === "gpt" ? "AI Live" : "Local Engine"}
          </span>
        </div>

        {sessionExpired && (
          <Link
            href="/login"
            className="hidden items-center gap-1.5 rounded-full border border-high/40 bg-high/10 px-2.5 py-1 text-[11px] font-medium text-high sm:inline-flex"
          >
            <AlertTriangle className="h-3 w-3" />
            Session expired • Sign in
          </Link>
        )}

        <button
          type="button"
          onClick={openCommandBar}
          className="ml-auto hidden items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-subtle transition hover:border-border-strong hover:text-muted md:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="w-40 text-left text-xs lg:w-52">Jump, add task, or ask AI…</span>
          <kbd className="rounded border border-border bg-bg px-1.5 font-mono text-[10px] text-subtle">⌘K</kbd>
        </button>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <NotificationCenter />

          <Link href="/tasks?new=1">
            <Button size="sm" className="hidden sm:inline-flex">
              <Plus className="h-4 w-4" />
              New task
            </Button>
          </Link>

          {clerkEnabled && isSignedIn ? (
            <div className="flex h-9 w-9 items-center justify-center">
              <UserButton />
            </div>
          ) : (
            <Link
              href="/login"
              className="grid h-9 w-9 place-items-center rounded-full border border-brand/40 bg-surface-2 text-xs font-semibold text-fg transition hover:border-brand"
              title={`${user.name} (Demo Workspace)`}
            >
              {user.initials}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
