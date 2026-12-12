"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Play, ShieldCheck, Sparkles } from "lucide-react";
import { SignUp } from "@clerk/nextjs";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
import { authMode, enterDemoMode } from "@/lib/auth";
import { clerkAppearance } from "@/lib/clerk-appearance";

export default function SignUpPage() {
  const router = useRouter();
  const mode = authMode();

  const startDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-2">
      <div className="relative hidden border-r border-border bg-bg-elevated lg:block">
        <div className="absolute inset-0 bg-grid opacity-30" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link href="/"><Logo /></Link>
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
              <Sparkles className="h-3.5 w-3.5" /> Executive Command Center
            </div>
            <h1 className="max-w-md font-display text-4xl font-bold leading-tight text-fg">
              Build momentum, <span className="text-gradient">protect every deadline.</span>
            </h1>
            <p className="mt-4 max-w-sm text-muted">
              Create your workspace to sync tasks, focus blocks, goals, and deadline
              risk alerts across sessions.
            </p>
            <div className="mt-8 flex items-center gap-3 text-xs text-subtle">
              <ShieldCheck className="h-4 w-4 text-low" />
              Secured by Clerk and row-scoped persistence.
            </div>
          </div>
          <p className="text-xs text-subtle">© 2026 Pulse. AI Chief of Staff.</p>
        </div>
      </div>

      <div className="grid place-items-center p-6">
        <div className="w-full max-w-sm space-y-4">
          <div className="mb-6 flex justify-center lg:hidden"><Logo /></div>
          {mode === "clerk" ? (
            <SignUp
              routing="path"
              path="/sign-up"
              appearance={clerkAppearance}
              signInUrl="/login"
              fallbackRedirectUrl="/dashboard"
              forceRedirectUrl="/dashboard"
            />
          ) : (
            <div className="rounded-2xl border border-border bg-bg-elevated p-6 text-center">
              <h2 className="font-display text-xl font-semibold text-fg">Launch Demo Workspace</h2>
              <p className="mt-1 text-sm text-muted">
                Clerk keys are not configured. Enter the pre-populated Chief of Staff workspace right away.
              </p>
              <Button onClick={startDemo} className="mt-5 w-full" size="lg">
                <Play className="h-4 w-4" /> Explore Live Demo
              </Button>
              <Link href="/login" className="mt-3 block text-xs text-brand-2 hover:underline">
                Back to Sign In
              </Link>
            </div>
          )}

          {mode === "clerk" && (
            <div className="rounded-2xl border border-border bg-bg-elevated p-4 text-center">
              <p className="text-xs text-muted">Want to test immediately without an account?</p>
              <Button type="button" variant="secondary" size="sm" onClick={startDemo} className="mt-3 w-full">
                <Play className="h-3.5 w-3.5 text-brand-2" />
                Explore Live Demo
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
