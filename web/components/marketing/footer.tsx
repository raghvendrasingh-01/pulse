import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { Logo } from "@/components/app/logo";

const GROUPS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "How it works", href: "/#how" },
      { label: "FAQ", href: "/#faq" },
      { label: "Live Demo", href: "/dashboard" },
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
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-bg/10 bg-ink px-4 pb-8 pt-16 text-bg">
      <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-30" aria-hidden="true" />
      <p
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[4.5vw] left-1/2 -translate-x-1/2 select-none whitespace-nowrap font-display text-[21vw] leading-none tracking-[-0.05em] text-bg/[0.045]"
      >
        Pulse
      </p>

      <div className="relative mx-auto max-w-7xl">
        <div className="grid gap-10 pb-14 md:grid-cols-[1.5fr_2fr]">
          <div>
            <Logo className="text-bg" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-bg/55">
              Your AI Chief of Staff. Plans your day, protects your deadlines, and keeps
              you moving — before things slip.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-md border border-bg/12 bg-bg/[0.045] px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-bg/45">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-bright" />
              The Daily Edition · Vol. 01
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-bg/35">
                  {g.title}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {g.links.map((l) => (
                    <li key={l.label}>
                      <Link
                        href={l.href}
                        className="text-sm text-bg/60 transition-colors hover:text-brand-bright"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 border-t border-bg/10 pt-5 font-mono text-[10px] uppercase tracking-[0.12em] text-bg/35 sm:flex-row sm:items-center">
          <p>© 2026 Pulse. Built for the last-minute life.</p>
          <div className="flex items-center gap-5">
            <span className="text-bg/30">Chronically on time.</span>
            <a
              href="#top"
              className="inline-flex items-center gap-1.5 rounded-md border border-bg/12 px-2.5 py-1.5 text-bg/55 transition hover:border-brand-bright/40 hover:text-bg"
            >
              Back to top <ArrowUp className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
