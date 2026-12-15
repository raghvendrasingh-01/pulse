"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Play } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Reveal } from "./reveal";
import { enterDemoMode } from "@/lib/auth";
import BlurText from "@/components/reactbits/BlurText";
import StarBorder from "@/components/reactbits/StarBorder";
import LightRays from "@/components/reactbits/LightRays";
import { cn } from "@/lib/utils";

export function CTA() {
  const router = useRouter();

  const openDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <section className="px-4 py-20 sm:py-24">
      <Reveal>
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-2xl border border-ink bg-ink p-8 text-center text-bg shadow-[8px_8px_0_0_var(--color-brand)] sm:p-14 lg:p-16">
          <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-50" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_130%_at_85%_0%,rgba(255,122,77,0.22),transparent_55%)]" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-0 opacity-60" aria-hidden="true">
            <LightRays
              raysOrigin="top-right"
              raysColor="#FF7A4D"
              raysSpeed={0.5}
              lightSpread={0.65}
              rayLength={1.2}
              rayDensity={0.9}
              tilt={-10}
              glow={0.9}
              haze={0.32}
              intensity={0.9}
              pulsating={false}
              noiseAmount={0}
            />
          </div>

          <div className="relative">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-bright">
              05 / Your move
            </p>

            <div role="heading" aria-level={2} className="mx-auto mt-6 max-w-4xl">
              <BlurText
                text="Stop reacting to deadlines."
                delay={90}
                stepDuration={0.32}
                distance={42}
                blur={9}
                className="justify-center font-display text-[40px] leading-[0.94] tracking-[-0.03em] text-bg sm:text-[62px] lg:text-[70px]"
              />
              <BlurText
                text="Start beating them."
                delay={140}
                stepDuration={0.32}
                distance={42}
                blur={9}
                className="mt-1 justify-center font-display text-[40px] italic leading-[0.94] tracking-[-0.03em] text-brand-bright sm:text-[62px] lg:text-[70px]"
              />
            </div>

            <p className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-bg/60 sm:text-base">
              Give Pulse your week. Get back a plan, a clear head, and deadlines that no
              longer sneak up on you.
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <StarBorder
                as="button"
                type="button"
                onClick={openDemo}
                theme="light"
                backgroundColor="#F2EDE2"
                textColor="#14110E"
                borderColor="rgba(242,237,226,0.3)"
                color="#C43A14"
                trailColor="#0F6B5E"
                duration={5}
                thickness={1.25}
                radius={12}
                glow={0.75}
                className="justify-center text-sm font-semibold"
              >
                <Play className="h-4 w-4" />
                Explore Live Demo
                <ArrowRight className="h-4 w-4" />
              </StarBorder>
              <Link
                href="/login"
                className={cn(buttonVariants({ size: "lg", variant: "inverse" }), "justify-center")}
              >
                Sign in with Clerk
              </Link>
            </div>

            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.14em] text-bg/40">
              No signup wall · Takes 10 seconds · Demo resets anytime
            </p>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
