"use client";

import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  CalendarClock,
  Play,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { enterDemoMode } from "@/lib/auth";
import { LiveClock } from "@/components/ui/live-clock";
import { SplitFlapClock } from "@/components/ui/split-flap-clock";
import Radar from "@/components/reactbits/Radar";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const handleDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <section className="relative overflow-hidden bg-ink text-paper">
      {/* Atmosphere */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-grid-ink opacity-60" />
        <div className="absolute -right-[22%] top-[-18%] h-[980px] w-[980px] rounded-full bg-guilloche opacity-45 [mask-image:radial-gradient(circle,#000_0%,transparent_68%)]" />
        <div className="absolute left-1/2 top-1/3 h-[560px] w-[560px] -translate-x-1/2 rounded-full bg-brand/[0.07] blur-[130px]" />
        <div className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-ink via-ink/85 to-transparent" />
        <div className="absolute right-10 top-24 hidden h-[420px] w-px bg-gradient-to-b from-transparent via-paper/15 to-transparent lg:block" />
        <div className="absolute right-8 top-24 hidden font-mono text-[8px] uppercase tracking-[0.3em] text-paper/45 [writing-mode:vertical-rl] lg:block">
          Calibrated · 2026 · Local
        </div>
      </div>

      <div className="relative mx-auto max-w-[1500px] px-5 pb-10 pt-28 sm:px-8 sm:pt-32">
        {/* Masthead */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-paper/12 py-2.5 font-mono text-[9px] uppercase tracking-[0.2em] text-paper/55"
        >
          <span className="inline-flex items-center gap-2 text-paper/70">
            <span className="h-1.5 w-1.5 rounded-full bg-brand animate-blink" />
            Pulse — AI Chief of Staff
          </span>
          <span className="hidden md:inline">Precision timekeeping for unreliable calendars</span>
          <span className="inline-flex items-center gap-2">
            <span className="text-brand-2">●</span> Local engine · online
            <LiveClock className="ml-1 text-paper/55" />
          </span>
        </motion.div>

        <div className="grid items-start gap-12 pb-4 pt-10 lg:grid-cols-12 lg:gap-8 lg:pt-14">
          {/* Statement */}
          <div className="lg:col-span-7">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease }}
              className="inline-flex items-center gap-2.5 border border-brand/35 bg-brand/[0.08] px-2.5 py-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brand-bright"
            >
              <Sparkles className="h-3 w-3" />
              The last-minute life saver
            </motion.p>

            <h1 className="mt-7 font-display text-[clamp(4.1rem,9.1vw,9.4rem)] leading-[0.8] tracking-[-0.045em] text-paper">
              <span className="sr-only">Time is the only deadline.</span>
              {[
                { text: "Time is", cls: "", delay: 0.06 },
                { text: "the only", cls: "italic text-brand-bright", delay: 0.14 },
                { text: "deadline", cls: "", delay: 0.22 },
              ].map((line) => (
                <motion.span
                  key={line.text}
                  aria-hidden="true"
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, ease, delay: line.delay }}
                  className={cn("block", line.cls)}
                >
                  {line.text}
                  {line.text === "deadline" && <span className="text-brand">.</span>}
                </motion.span>
              ))}
            </h1>

            <div className="mt-9 grid gap-8 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:items-end">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease, delay: 0.3 }}
                className="min-w-0"
              >
                <p className="max-w-md text-[15px] leading-relaxed text-paper/60">
                  Pulse is the AI chief of staff that plans your day, defends your
                  calendar, and moves <em className="text-paper">before</em> your deadlines do.
                  Not another to-do list.
                </p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={handleDemo}
                    className={cn(
                      buttonVariants({ size: "lg" }),
                      "cta-sheen group h-12 justify-between gap-4 border-brand bg-brand px-5 text-ink shadow-[4px_4px_0_0_var(--color-paper)] hover:border-brand hover:bg-brand-bright hover:shadow-[6px_6px_0_0_var(--color-paper)]"
                    )}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Play className="h-4 w-4" />
                      Enter the live workspace
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                  <a
                    href="#how"
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "lg" }),
                      "h-12 justify-center gap-2 border border-paper/15 px-5 text-paper/70 hover:border-paper/35 hover:bg-paper/[0.05] hover:text-paper"
                    )}
                  >
                    See the method
                    <ArrowDown className="h-4 w-4" />
                  </a>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease, delay: 0.4 }}
                className="min-w-0 border-l border-paper/12 pl-5"
              >
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-paper/55">
                  Operating principle
                </p>
                <p className="mt-2 font-display text-[22px] leading-[1.12] tracking-tight text-paper/85">
                  Most tools remember.{" "}
                  <span className="italic text-brand-bright">Pulse intervenes.</span>
                </p>
                <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-paper/50">
                  No signup wall · deterministic intelligence
                  <br />
                  Optional GPT · optional calendar
                </p>
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.55 }}
              className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-paper/10 pt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-paper/55"
            >
              <span><span className="text-paper">94%</span> deadlines met</span>
              <span><span className="text-paper">5.2h</span> reclaimed / week</span>
              <span><span className="text-paper">60s</span> to a full plan</span>
              <span className="text-brand-2">All systems nominal</span>
            </motion.div>
          </div>

          {/* Instrument cluster */}
          <motion.div
            initial={{ opacity: 0, y: 34 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease, delay: 0.35 }}
            className="relative lg:col-span-5"
          >
            <div className="relative">
              <div
                aria-hidden="true"
                className="absolute -inset-2 border border-paper/[0.07]"
              />
              <div className="relative overflow-hidden border border-paper/15 bg-[#0a0c0e] shadow-[14px_14px_0_0_rgba(255,90,31,0.14),0_40px_90px_-40px_#000]">
                {/* Console header */}
                <div className="flex items-center justify-between gap-3 border-b border-paper/10 px-4 py-2.5">
                  <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-paper/50">
                    <span className="flex gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-3" />
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-2" />
                    </span>
                    Pulse / Mission Control
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-paper/50">
                    Ref. 001 · Local
                  </span>
                </div>

                {/* Clock + date */}
                <div className="flex items-end justify-between gap-3 border-b border-paper/10 px-4 py-3.5">
                  <div>
                    <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-paper/55">
                      Local time / 24h
                    </p>
                    <SplitFlapClock className="mt-1.5" fontSize={26} />
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-paper/55">
                      Next deadline
                    </p>
                    <p className="mt-1 font-mono text-[22px] leading-none tracking-[-0.04em] text-brand-bright tabular-nums">
                      06:12:44
                    </p>
                    <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.12em] text-paper/50">
                      DS Assignment 3
                    </p>
                  </div>
                </div>

                {/* Radar */}
                <div className="relative aspect-[1.08/1] overflow-hidden bg-[#07090a]">
                  <div
                    className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,90,31,0.10),transparent_68%)]"
                    aria-hidden="true"
                  />
                  <Radar
                    className="absolute inset-0"
                    color="#FF7A4D"
                    backgroundColor="transparent"
                    mode="sweep"
                    speed={0.7}
                    trail={0.5}
                    scale={0.92}
                    ringCount={5}
                    spokeCount={12}
                    ticks
                    targets={7}
                    clutter={0.5}
                    glow={1.1}
                    brightness={1.05}
                    gridOpacity={0.8}
                    lineWidth={0.8}
                    mouseInteraction
                    intro
                    grain={0.02}
                    opacity={0.95}
                  />
                  <div className="pointer-events-none absolute inset-0">
                    <span className="absolute left-3 top-3 font-mono text-[8px] uppercase tracking-[0.18em] text-paper/45">
                      Deadline radar / live sweep
                    </span>
                    <span className="absolute right-3 top-3 font-mono text-[8px] uppercase tracking-[0.16em] text-brand-2">
                      ● 7 contacts
                    </span>
                    <span className="absolute bottom-3 left-3 h-px w-10 bg-paper/25" />
                    <span className="absolute bottom-3 right-3 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/55">
                      360° · 2.4h horizon
                    </span>
                  </div>
                </div>

                {/* Risk callout */}
                <div className="grid grid-cols-[1fr_auto] items-center gap-4 border-t border-paper/10 bg-brand/[0.07] px-4 py-3">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-brand-bright">
                      <ShieldAlert className="h-3 w-3" />
                      At risk · start now
                    </p>
                    <p className="mt-1 truncate font-display text-[19px] leading-tight tracking-tight text-paper">
                      DS Assignment 3
                      <span className="text-paper/55"> — 6h work, 2h free.</span>
                    </p>
                  </div>
                  <div className="border-l border-brand/25 pl-4 text-right">
                    <p className="font-mono text-[30px] leading-none tracking-[-0.05em] text-brand-bright tabular-nums">
                      72<span className="text-[13px]">%</span>
                    </p>
                    <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.18em] text-paper/55">
                      miss risk
                    </p>
                  </div>
                </div>

                {/* Readouts */}
                <div className="grid grid-cols-3 divide-x divide-paper/10 border-t border-paper/10">
                  {[
                    { label: "Focus today", value: "4.2", unit: "h", tone: "text-paper" },
                    { label: "Protected", value: "3", unit: "blocks", tone: "text-brand-2" },
                    { label: "Tasks open", value: "9", unit: "items", tone: "text-paper" },
                  ].map((r) => (
                    <div key={r.label} className="px-3.5 py-3">
                      <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-paper/50">
                        {r.label}
                      </p>
                      <p className={cn("mt-1 font-mono text-[19px] leading-none tabular-nums", r.tone)}>
                        {r.value}
                        <span className="ml-1 text-[8px] uppercase tracking-[0.1em] text-paper/50">
                          {r.unit}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-paper/10 px-4 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-paper/45">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="h-3 w-3" />
                    Recalculated 09:41:07
                  </span>
                  <span>Risk engine · v4</span>
                </div>
              </div>

              {/* Floating directive — layered instrument note */}
              <motion.div
                animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                className="absolute -left-10 top-[36%] hidden w-44 border border-paper/15 bg-ink-2 p-3.5 shadow-[6px_6px_0_0_var(--color-brand)] xl:block"
              >
                <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-brand">
                  Directive 04
                </p>
                <p className="mt-1.5 font-display text-[20px] leading-[1.05] tracking-tight text-paper">
                  Clear the evening. <em className="text-brand-bright">Start now.</em>
                </p>
                <div className="mt-2.5 flex items-center gap-1.5 border-t border-paper/10 pt-2 font-mono text-[8px] uppercase tracking-[0.1em] text-paper/55">
                  <span className="h-1 w-1 rounded-full bg-brand-2" />
                  Auto-scheduled
                </div>
              </motion.div>

            </div>

            <div className="mt-8 flex items-center justify-between gap-3 border-t border-paper/10 pt-3 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/50">
              <span>Fig. 01 — the day, under control</span>
              <span className="inline-flex items-center gap-1.5 text-brand-2">
                <span className="h-1 w-1 rounded-full bg-brand-2" />
                Live
              </span>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Ticker */}
      <div className="relative border-y border-paper/10 bg-paper/[0.02] py-2.5">
        <div className="marquee-mask flex overflow-hidden">
          <div className="flex w-max shrink-0 animate-ticker items-center">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex items-center" aria-hidden={copy === 1}>
                {[
                  "Deadline radar",
                  "Auto-scheduler",
                  "Jarvis command",
                  "Focus protection",
                  "Risk scoring",
                  "Weekly autopsy",
                  "Habit streaks",
                  "Calendar sync",
                ].map((item, i) => (
                  <span
                    key={`${copy}-${item}`}
                    className="flex items-center gap-6 px-6 font-mono text-[9px] uppercase tracking-[0.22em] text-paper/45"
                  >
                    <span className={i % 4 === 0 ? "text-brand" : "text-paper/45"}>✳</span>
                    {item}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

    </section>
  );
}
