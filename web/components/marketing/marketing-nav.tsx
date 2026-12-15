"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { enterDemoMode } from "@/lib/auth";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#faq", label: "FAQ" },
];

export function MarketingNav() {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const openDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4">
      <nav
        className={cn(
          "mx-auto flex w-full max-w-7xl items-center gap-2 rounded-2xl border px-3 py-2 transition-all duration-300 sm:px-4",
          scrolled
            ? "border-border bg-bg/90 shadow-[0_18px_40px_-28px_rgba(25,21,16,0.45)] backdrop-blur-md"
            : "border-transparent bg-transparent"
        )}
      >
        <Link href="/" className="mr-2 shrink-0" aria-label="Pulse home">
          <Logo />
        </Link>
        <div className="ml-2 hidden items-center gap-0.5 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:bg-surface/70 hover:text-fg"
            >
              {l.label}
            </a>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/login"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "hidden h-9 font-medium sm:inline-flex"
            )}
          >
            Sign in
          </Link>
          <Button size="sm" onClick={openDemo} className="h-9 px-4">
            Explore Live Demo
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </nav>
    </header>
  );
}
