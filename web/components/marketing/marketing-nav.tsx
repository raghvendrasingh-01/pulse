"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Menu, X, Play } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { LiveClock } from "@/components/ui/live-clock";
import { enterDemoMode } from "@/lib/auth";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "#features", label: "Capabilities", n: "01" },
  { href: "#how", label: "Method", n: "02" },
  { href: "#notes", label: "Field notes", n: "03" },
  { href: "#faq", label: "FAQ", n: "04" },
];

export function MarketingNav() {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => closeRef.current?.focus());

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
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

  const openDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 px-4 pt-3 sm:px-6">
        <nav
          className={cn(
            "mx-auto flex w-full max-w-[1500px] items-center gap-4 border-b px-1 py-3 transition-all duration-300 sm:px-2",
            scrolled
              ? "border-paper/12 bg-ink/75 backdrop-blur-xl"
              : "border-transparent bg-transparent"
          )}
        >
          <Link href="/" className="flex h-11 shrink-0 items-center" aria-label="Pulse home">
            <Logo className="text-paper" />
          </Link>

          <span className="ml-4 hidden h-7 items-center gap-2 border-l border-paper/15 pl-4 font-mono text-[9px] uppercase tracking-[0.16em] text-paper/45 xl:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-2 animate-blink" />
            AI chief of staff
          </span>

          <div className="mx-auto hidden items-center gap-1 lg:flex">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="group inline-flex items-baseline gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-paper/60 transition-colors hover:bg-paper/[0.05] hover:text-paper"
              >
                <span className="font-mono text-[8px] tracking-[0.1em] text-brand/70 group-hover:text-brand">
                  {l.n}
                </span>
                {l.label}
              </a>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-2.5 lg:ml-0">
            <span className="hidden items-center gap-2 border border-paper/12 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-paper/50 md:inline-flex">
              <span className="h-1 w-1 rounded-full bg-brand" />
              <LiveClock showSeconds className="text-[10px] text-paper/70" />
            </span>
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "hidden h-11 font-medium text-paper/60 hover:text-paper sm:inline-flex"
              )}
            >
              Sign in
            </Link>
            <Button
              size="sm"
              onClick={openDemo}
              className="h-11 gap-1.5 border-brand bg-brand px-3.5 text-ink shadow-[3px_3px_0_0_var(--color-paper)] hover:border-brand hover:bg-brand-bright hover:shadow-[4px_4px_0_0_var(--color-paper)]"
            >
              <Play className="h-3 w-3" />
              Live demo
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-expanded={open}
              className="grid h-11 w-11 place-items-center border border-paper/15 text-paper/70 transition hover:border-paper/40 hover:text-paper lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </nav>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            tabIndex={-1}
            className="fixed inset-0 z-[60] flex flex-col bg-ink text-paper lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div
              className="pointer-events-none absolute inset-0 bg-guilloche opacity-40"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-brand/15 blur-[100px]"
              aria-hidden="true"
            />

            <div className="relative flex items-center justify-between border-b border-paper/10 px-5 py-4">
              <Logo className="text-paper" />
              <div className="flex items-center gap-4">
                <LiveClock showSeconds className="text-[10px] text-paper/50" />
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className="grid h-11 w-11 place-items-center border border-paper/20 text-paper/80"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative flex flex-1 flex-col justify-center px-5">
              <p className="label-mono mb-6 text-brand">Index</p>
              <nav aria-label="Mobile navigation">
                {LINKS.map((l, i) => (
                  <motion.a
                    key={l.href}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.06 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                    className="group flex items-end justify-between gap-4 border-b border-paper/10 py-4"
                  >
                    <span className="flex items-baseline gap-4">
                      <span className="font-mono text-[10px] tracking-[0.14em] text-brand/70">
                        {l.n}
                      </span>
                      <span className="font-display text-[clamp(2.2rem,9vw,3rem)] leading-none tracking-[-0.03em] text-paper transition group-hover:text-brand-bright">
                        {l.label}
                      </span>
                    </span>
                    <ArrowUpRight className="mb-1 h-5 w-5 text-paper/30 transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-brand" />
                  </motion.a>
                ))}
              </nav>
            </div>

            <div className="relative border-t border-paper/10 px-5 py-5">
              <Button
                onClick={() => {
                  setOpen(false);
                  openDemo();
                }}
                className="h-12 w-full justify-between border-brand bg-brand px-4 text-ink"
              >
                Explore the live workspace
                <ArrowUpRight className="h-4 w-4" />
              </Button>
              <div className="mt-3 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-paper/40">
                <Link href="/login" className="inline-flex min-h-11 items-center hover:text-paper">
                  Sign in
                </Link>
                <span>Pulse / 2026</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
