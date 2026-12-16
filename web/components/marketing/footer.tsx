"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { enterDemoMode } from "@/lib/auth";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { LiveClock } from "@/components/ui/live-clock";

const GROUPS = [
  {
    title: "Product",
    links: [
      { label: "Capabilities", href: "/#features" },
      { label: "Method", href: "/#how" },
      { label: "Field notes", href: "/#notes" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Workspace",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "AI Planner", href: "/planner" },
      { label: "Calendar", href: "/calendar" },
      { label: "Analytics", href: "/analytics" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Sign up", href: "/sign-up" },
      { label: "Live demo", href: "/dashboard" },
    ],
  },
];

const CLOCKS = [
  { city: "New York", zone: "America/New_York" },
  { city: "London", zone: "Europe/London" },
  { city: "Tokyo", zone: "Asia/Tokyo" },
];

export function Footer() {
  const router = useRouter();
  const openDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <footer className="relative overflow-hidden border-t border-paper/10 bg-ink px-5 pb-8 pt-16 text-paper sm:px-8">
      <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-30" aria-hidden="true" />
      <p
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[4.5vw] left-1/2 -translate-x-1/2 select-none whitespace-nowrap font-display text-[22vw] leading-none tracking-[-0.06em] text-paper/[0.035]"
      >
        Pulse
      </p>

      <div className="relative mx-auto max-w-[1500px]">
        {/* Clocks strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-paper/10 pb-4 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/35">
          <span className="inline-flex items-center gap-2 text-paper/55">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-2 animate-blink" />
            All systems nominal
          </span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {CLOCKS.map((c) => (
              <LiveClock
                key={c.city}
                label={c.city}
                timeZone={c.zone}
                className="text-paper/55"
              />
            ))}
          </div>
        </div>

        <div className="grid gap-10 py-12 md:grid-cols-[1.5fr_2fr]">
          <div>
            <Logo className="text-paper" />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-paper/50">
              Your AI chief of staff. Plans the day, defends the deadlines,
              and keeps you moving — before things slip.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 border border-paper/12 bg-paper/[0.035] px-2.5 py-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-paper/40">
              <span className="h-1 w-1 rounded-full bg-brand" />
              Ref. 001 · The timekeeper
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <p className="font-mono text-[8px] font-semibold uppercase tracking-[0.18em] text-paper/30">
                  {g.title}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {g.links.map((l) => (
                    <li key={l.label}>
                      {l.label === "Live demo" ? (
                        <button
                          type="button"
                          onClick={openDemo}
                          className="group inline-flex min-h-7 items-center gap-1.5 py-1 text-[13px] text-paper/55 transition-colors hover:text-brand-bright"
                        >
                          {l.label}
                          <ArrowUpRight className="h-2.5 w-2.5 opacity-0 transition group-hover:opacity-100" />
                        </button>
                      ) : (
                        <Link
                          href={l.href}
                          className="group inline-flex min-h-7 items-center gap-1.5 py-1 text-[13px] text-paper/55 transition-colors hover:text-brand-bright"
                        >
                          {l.label}
                          <ArrowUpRight className="h-2.5 w-2.5 opacity-0 transition group-hover:opacity-100" />
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 border-t border-paper/10 pt-5 font-mono text-[8px] uppercase tracking-[0.14em] text-paper/30 sm:flex-row sm:items-center">
          <p>© 2026 Pulse. Built for the last-minute life.</p>
          <div className="flex items-center gap-5">
            <span className="text-paper/25">Chronically on time.</span>
            <a
              href="#top"
              className="inline-flex items-center gap-1.5 border border-paper/12 px-2.5 py-1.5 text-paper/45 transition hover:border-brand-bright/40 hover:text-paper"
            >
              Back to top <ArrowUp className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
