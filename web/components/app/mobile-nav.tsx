"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ListChecks, Sparkles, Flame, BarChart3 } from "lucide-react";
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
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
      <div className="mx-3 mb-3 flex items-center justify-around rounded-2xl border border-bg/10 bg-ink px-2 py-2 text-bg shadow-[0_20px_45px_-16px_rgba(25,21,16,0.6)]">
        {ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[10px] font-medium transition-colors",
                active ? "bg-bg text-ink shadow-[2px_2px_0_0_var(--color-brand)]" : "text-bg/55 hover:text-bg"
              )}
            >
              <item.icon className={cn("h-5 w-5", active && "text-brand")} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
