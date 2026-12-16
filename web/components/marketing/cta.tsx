"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Play } from "lucide-react";
import { Reveal } from "./reveal";
import BlurText from "@/components/reactbits/BlurText";
import { buttonVariants } from "@/components/ui/button";
import { authMode, enterDemoMode } from "@/lib/auth";
import { cn } from "@/lib/utils";

function Dial() {
  const center = 160;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[330px]">
      <svg viewBox="0 0 320 320" className="h-full w-full" aria-hidden="true">
        <circle cx={center} cy={center} r="148" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="1" />
        <circle cx={center} cy={center} r="136" fill="none" stroke="var(--color-ink)" strokeWidth="0.75" opacity="0.25" />
        <circle cx={center} cy={center} r="84" fill="none" stroke="var(--color-ink)" strokeWidth="0.5" opacity="0.12" />
        {Array.from({ length: 60 }, (_, i) => {
          const major = i % 5 === 0;
          return (
            <line
              key={i}
              x1={center}
              y1={major ? 20 : 24}
              x2={center}
              y2={major ? 34 : 29}
              transform={`rotate(${i * 6} ${center} ${center})`}
              stroke="var(--color-ink)"
              strokeWidth={major ? 1.6 : 0.8}
              opacity={major ? 0.85 : 0.35}
            />
          );
        })}
        {[12, 3, 6, 9].map((h) => {
          const angle = (h * 30 - 90) * (Math.PI / 180);
          return (
            <text
              key={h}
              x={center + Math.cos(angle) * 112}
              y={center + Math.sin(angle) * 112 + 4}
              textAnchor="middle"
              fontFamily="var(--font-mono)"
              fontSize="11"
              fontWeight="600"
              fill="var(--color-ink)"
            >
              {h}
            </text>
          );
        })}
        {/* hands — fixed at 10:10, the classic product-shot time */}
        <line x1={center} y1={center} x2={center - 62} y2={center - 48} stroke="var(--color-ink)" strokeWidth="3.5" strokeLinecap="round" />
        <line x1={center} y1={center} x2={center + 40} y2={center - 62} stroke="var(--color-ink)" strokeWidth="2.4" strokeLinecap="round" />
        <g className="animate-second-hand" style={{ transformOrigin: "160px 160px" }}>
          <line x1={center} y1={center + 22} x2={center} y2={center - 112} stroke="var(--color-brand)" strokeWidth="0.9" strokeLinecap="round" />
          <circle cx={center} cy={center - 112} r="2.4" fill="var(--color-brand)" />
        </g>
        <circle cx={center} cy={center} r="6.5" fill="var(--color-brand)" />
        <circle cx={center} cy={center} r="2.4" fill="var(--color-paper)" />
      </svg>
      <div className="absolute inset-x-0 bottom-[16%] text-center">
        <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink/70">
          T-minus · every second
        </p>
      </div>
    </div>
  );
}

export function CTA() {
  const router = useRouter();
  const mode = authMode();
  const openDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <section className="relative overflow-hidden bg-paper px-5 py-14 text-ink sm:px-8 sm:py-16">
      <div className="relative mx-auto max-w-[1500px]">
        <Reveal>
          <div className="relative overflow-hidden bg-brand text-ink">
            <div
              className="pointer-events-none absolute inset-0 bg-guilloche opacity-[0.16] invert"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-ink/15"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full border border-ink/10"
              aria-hidden="true"
            />
            <p
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-[4vw] left-1/2 -translate-x-1/2 select-none whitespace-nowrap font-display text-[22vw] leading-none tracking-[-0.06em] text-ink/[0.05]"
            >
              Pulse
            </p>

            <div className="relative grid items-center gap-10 p-7 sm:p-12 lg:grid-cols-[1.35fr_0.65fr] lg:p-14">
              <div>
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-ink/75">
                  06 / The invitation
                </p>

                <div role="heading" aria-level={2} className="mt-5 max-w-3xl">
                  <BlurText
                    text="The clock is running."
                    delay={80}
                    stepDuration={0.3}
                    distance={30}
                    blur={7}
                    className="font-display text-[clamp(2.9rem,5.6vw,5.6rem)] leading-[0.88] tracking-[-0.04em] text-ink"
                  />
                  <p className="mt-1 max-w-xl font-display text-[clamp(1.7rem,3vw,2.8rem)] italic leading-[0.95] tracking-[-0.03em] text-ink/75">
                    Take back the next hour.
                  </p>
                </div>

                <p className="mt-5 max-w-lg text-sm leading-relaxed text-ink/75">
                  Give Pulse your week. Get back a plan, a clear head, and deadlines that
                  stop sneaking up on you. The full workspace is open — no signup, no setup.
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={openDemo}
                    className={cn(
                      buttonVariants({ size: "lg" }),
                      "group h-12 justify-between gap-5 border-ink bg-ink px-5 text-paper shadow-[4px_4px_0_0_rgba(5,6,7,0.25)] hover:border-ink hover:bg-ink-2 hover:text-paper hover:shadow-[6px_6px_0_0_rgba(5,6,7,0.3)]"
                    )}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Play className="h-4 w-4" />
                      Enter the live workspace
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                  <Link
                    href="/login"
                    className="inline-flex h-12 items-center justify-center border border-ink/30 px-5 text-sm font-semibold text-ink/75 transition hover:border-ink hover:bg-ink/[0.06] hover:text-ink"
                  >
                    {mode === "clerk" ? "Sign in with Clerk" : "Sign in"}
                  </Link>
                </div>

                <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.16em] text-ink/70">
                  No signup wall · demo resets anytime · deterministic by default
                </p>
              </div>

              <div className="relative hidden lg:block">
                <Dial />
                <div className="mt-4 flex items-center justify-between border-t border-ink/20 pt-3 font-mono text-[8px] uppercase tracking-[0.16em] text-ink/75">
                  <span>Ref. 001 / 2026</span>
                  <span>Swiss-ish</span>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
