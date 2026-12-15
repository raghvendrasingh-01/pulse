"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Play } from "lucide-react";
import { SignUp } from "@clerk/nextjs";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { authMode, enterDemoMode } from "@/lib/auth";
import { clerkAppearance } from "@/lib/clerk-appearance";
import StarBorder from "@/components/reactbits/StarBorder";

export default function SignUpPage() {
  const router = useRouter();
  const mode = authMode();

  const startDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[1.05fr_0.95fr]">
      <AuthShowcase
        kicker="Executive Command Center"
        title="Build momentum,"
        accent="protect every deadline."
        description="Create your workspace to sync tasks, focus blocks, goals, and deadline risk alerts across sessions."
        trust="Secured by Clerk and row-scoped persistence."
      />

      <main className="relative flex min-h-screen flex-col justify-center overflow-x-clip px-5 py-12 sm:px-10 lg:px-14">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" aria-hidden="true" />
        <div className="relative z-10 mx-auto w-full max-w-[400px]">
          {mode === "clerk" ? (
            <div className="space-y-4">
              <Link href="/" className="mb-8 inline-flex lg:hidden" aria-label="Pulse home">
                <Logo />
              </Link>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
                New workspace
              </p>
              <h2 className="pb-2 font-display text-5xl leading-[0.92] tracking-[-0.03em] text-fg">
                Start your <span className="italic text-brand">edition.</span>
              </h2>
              <SignUp
                routing="path"
                path="/sign-up"
                appearance={clerkAppearance}
                signInUrl="/login"
                fallbackRedirectUrl="/dashboard"
                forceRedirectUrl="/dashboard"
              />
              <div className="rounded-2xl border border-border bg-surface p-4 text-center shadow-[inset_0_1px_0_rgb(255_255_255_/_0.75),0_22px_44px_-36px_rgb(25_21_16_/_0.38)]">
                <p className="text-xs text-muted">Want to test immediately without an account?</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={startDemo}
                  className="mt-3 w-full"
                >
                  <Play className="h-3.5 w-3.5 text-brand-2" />
                  Explore Live Demo
                </Button>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <Link href="/" className="mb-10 inline-flex lg:hidden" aria-label="Pulse home">
                <Logo />
              </Link>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
                New workspace · Free for students
              </p>
              <h2 className="mt-3 font-display text-[52px] leading-[0.92] tracking-[-0.03em] text-fg">
                Start your <span className="italic text-brand">edition.</span>
              </h2>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
                A full workspace, pre-loaded with sample tasks, a calendar, and a plan — no signup
                wall, no setup.
              </p>

              <div className="mt-8 rounded-2xl border border-fg/15 bg-surface p-5 shadow-[5px_5px_0_0_var(--color-fg)]">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">
                  Demo mode
                </p>
                <h3 className="mt-2 font-display text-[26px] leading-tight tracking-tight text-fg">
                  Launch the live workspace
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Clerk keys are not configured, so we’ll drop you straight into the pre-populated
                  Chief of Staff workspace.
                </p>
                <div className="mt-5">
                  <StarBorder
                    as="button"
                    type="button"
                    onClick={startDemo}
                    theme="dark"
                    backgroundColor="#14110E"
                    textColor="#F2EDE2"
                    borderColor="rgba(20,17,14,0.25)"
                    color="#FF7A4D"
                    trailColor="#F2EDE2"
                    duration={4.5}
                    thickness={1.25}
                    radius={12}
                    glow={0.75}
                    className="w-full justify-center py-3.5 text-sm font-semibold"
                  >
                    <Play className="h-4 w-4" /> Explore Live Demo
                    <ArrowRight className="h-4 w-4" />
                  </StarBorder>
                </div>
              </div>

              <p className="mt-6 text-center text-xs text-subtle">
                Already have a workspace?{" "}
                <Link href="/login" className="font-medium text-brand hover:underline">
                  Back to sign in
                </Link>
              </p>
            </motion.div>
          )}
        </div>
      </main>
    </div>
  );
}
