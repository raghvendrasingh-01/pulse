"use client";

import { ArrowDownRight, Brain, Sparkles, TrendingUp } from "lucide-react";
import { Reveal } from "./reveal";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    n: "01",
    icon: Brain,
    title: "Brain-dump",
    body: "Say it or type it: “I have an exam Friday, a hackathon this weekend, and an interview Tuesday.” No forms, no taxonomy.",
    meta: "Avg. 4 entries before the first plan",
  },
  {
    n: "02",
    icon: Sparkles,
    title: "Pulse plans",
    body: "It ranks the work with reasons, scores miss-risk, then bin-packs focus blocks into the real gaps around your meetings.",
    meta: "Runs locally · deterministic",
  },
  {
    n: "03",
    icon: TrendingUp,
    title: "The day holds",
    body: "When something slips, Pulse reschedules and re-scores in real time. The plan survives contact with your actual life.",
    meta: "Rebuilt on every change",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative scroll-mt-24 overflow-hidden bg-paper px-5 py-24 text-ink sm:px-8 sm:py-28">
      <div className="pointer-events-none absolute inset-0 paper-lines opacity-60" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 bottom-0 select-none font-display text-[28vw] leading-none tracking-[-0.06em] text-ink/[0.035]"
      >
        03
      </div>

      <div className="relative mx-auto max-w-[1500px]">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 border-t-2 border-ink pt-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-brand-ink">
                03 / The method
              </p>
              <h2 className="mt-4 max-w-3xl font-display text-[clamp(2.8rem,5.7vw,5.6rem)] leading-[0.88] tracking-[-0.04em]">
                From noise to a plan
                <br />
                in <em className="text-brand-ink">41 seconds.</em>
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-ink/55 md:pb-1.5">
              No brittle setup. No productivity system to maintain. Dump the week,
              connect a calendar if you have one, and let the engine do the arithmetic.
            </p>
          </div>
        </Reveal>

        <div className="relative mt-14 grid gap-0 md:grid-cols-3">
          {/* connector */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[52px] hidden h-px bg-ink/15 md:block"
          >
            <span className="absolute left-0 top-1/2 h-2 w-2 -translate-y-1/2 bg-brand" />
            <span className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 border border-ink/30" />
          </div>

          {STEPS.map((s, i) => (
            <Reveal
              key={s.n}
              i={i}
              className={cn(
                "relative border-x border-b border-t border-ink/12 bg-paper first:border-l md:border-l-0 md:first:border-l",
                i === 1 && "md:translate-y-8",
                i === 2 && "md:translate-y-16"
              )}
            >
              <div className="group relative h-full p-6 transition-colors hover:bg-ink/[0.035] sm:p-7">
                <div className="flex items-start justify-between gap-4">
                  <span className="grid h-11 w-11 place-items-center border border-ink/20 bg-paper text-brand-ink shadow-[3px_3px_0_0_rgb(5_6_7_/_0.14)]">
                    <s.icon className="h-5 w-5" />
                  </span>
                  <span className="font-display text-[clamp(3.4rem,5vw,4.6rem)] leading-[0.7] tracking-[-0.05em] text-outline-ink">
                    {s.n}
                  </span>
                </div>

                <p className="mt-10 font-mono text-[8px] font-semibold uppercase tracking-[0.18em] text-ink/60">
                  Step {s.n}
                </p>
                <h3 className="mt-2 font-display text-[30px] leading-none tracking-tight">{s.title}</h3>
                <p className="mt-3 text-[13.5px] leading-relaxed text-ink/60">{s.body}</p>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-ink/12 pt-3">
                  <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-ink/60">
                    {s.meta}
                  </span>
                  <ArrowDownRight className="h-3.5 w-3.5 text-brand-ink transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal>
          <div className="mt-28 flex flex-col justify-between gap-4 border-t border-ink/15 pt-5 sm:mt-36 sm:flex-row sm:items-center">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/65">
              Average time to first plan: <span className="text-brand-ink">41 seconds</span>
            </p>
            <a
              href="#notes"
              className="inline-flex items-center gap-2 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-ink/60 transition hover:text-brand-ink"
            >
              Read field notes from users
              <ArrowDownRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
