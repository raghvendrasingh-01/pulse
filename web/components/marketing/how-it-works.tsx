"use client";

import { PlugZap, Wand2, TrendingUp } from "lucide-react";
import { Reveal } from "./reveal";
import GlareHover from "@/components/reactbits/GlareHover";

const STEPS = [
  {
    icon: PlugZap,
    step: "01",
    title: "Connect & brain-dump",
    body: "Add your tasks and connect Google Calendar. Or just talk — “I have an exam Friday and a hackathon this weekend.”",
  },
  {
    icon: Wand2,
    step: "02",
    title: "Pulse plans everything",
    body: "It prioritizes with reasons, scores deadline risk, and drops focus blocks into the real gaps in your day.",
  },
  {
    icon: TrendingUp,
    step: "03",
    title: "It keeps you on track",
    body: "As the day shifts, Pulse reschedules, nudges, and protects your deadlines — so nothing slips.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative overflow-hidden bg-ink px-4 py-24 text-bg sm:py-28">
      <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-60" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -left-32 top-1/3 h-[420px] w-[420px] rounded-full bg-brand/20 blur-[110px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-24 bottom-0 h-[360px] w-[360px] rounded-full bg-brand-2/20 blur-[100px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 border-t border-bg/15 pt-5 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-bright">
                02 / How it works
              </p>
              <h2 className="mt-3 max-w-3xl font-display text-4xl leading-[0.95] tracking-tight text-bg sm:text-6xl">
                From chaos to a plan in <em className="text-brand-bright">60 seconds.</em>
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-bg/55 md:pb-1.5">
              No brittle setup. Dump what’s in your head, connect a calendar if you like,
              and let Pulse turn the noise into an ordered day.
            </p>
          </div>
        </Reveal>

        <div className="relative mt-12 grid gap-4 md:grid-cols-3">
          <div
            className="pointer-events-none absolute inset-x-10 top-[4.4rem] hidden h-px bg-gradient-to-r from-transparent via-bg/20 to-transparent md:block"
            aria-hidden="true"
          />
          {STEPS.map((s, i) => (
            <Reveal key={s.step} i={i} className="h-full">
              <GlareHover
                width="100%"
                height="100%"
                background="rgba(242, 237, 226, 0.045)"
                borderColor="rgba(242, 237, 226, 0.14)"
                borderRadius="16px"
                glareColor="#FF7A4D"
                glareOpacity={0.32}
                glareAngle={-35}
                glareSize={44}
                variant="sheen"
                blendMode="screen"
                rimGlint
                mode="hover"
                transitionDuration={700}
                className="h-full w-full"
              >
                <div className="relative flex h-full w-full flex-col items-start p-6 text-left sm:p-7">
                  <div className="flex w-full items-start justify-between">
                    <span className="relative z-10 grid h-14 w-14 place-items-center rounded-2xl border border-bg/15 bg-ink-2 text-brand-bright shadow-[3px_3px_0_0_rgba(255,122,77,0.3)]">
                      <s.icon className="h-6 w-6" />
                    </span>
                    <span className="font-display text-[52px] leading-none tracking-tight text-bg/20">
                      {s.step}
                    </span>
                  </div>
                  <div className="mt-8 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-bright">
                    Step {s.step}
                  </div>
                  <h3 className="mt-2 font-display text-[28px] leading-tight tracking-tight text-bg">
                    {s.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-bg/60">{s.body}</p>
                </div>
              </GlareHover>
            </Reveal>
          ))}
        </div>

        <Reveal i={2}>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-bg/12 pt-5 font-mono text-[10px] uppercase tracking-[0.14em] text-bg/40">
            <span>No credit card · Free for students · Your calendar stays yours</span>
            <span className="text-bg/55">Average time to first plan: 41 seconds</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
