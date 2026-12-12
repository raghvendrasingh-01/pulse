"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "./reveal";
import { enterDemoMode } from "@/lib/auth";

export function CTA() {
  const router = useRouter();

  const openDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <section className="px-4 py-20">
      <Reveal>
        <div className="card-sheen glass-strong relative mx-auto max-w-5xl overflow-hidden rounded-3xl p-10 text-center sm:p-16">
          <h2 className="mx-auto max-w-2xl font-display text-4xl font-bold tracking-tight text-fg sm:text-5xl">
            Stop reacting to deadlines. <span className="text-gradient">Start beating them.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-muted">
            Give Pulse your week. Get back a plan, a clear head, and deadlines
            that no longer sneak up on you.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" className="group" onClick={openDemo}>
              <Play className="h-4 w-4" />
              Explore Live Demo
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Button>
            <Link href="/login">
              <Button size="lg" variant="secondary">
                Sign in with Clerk
              </Button>
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
