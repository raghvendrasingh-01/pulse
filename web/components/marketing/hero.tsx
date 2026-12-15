"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Sparkles,
  ArrowRight,
  Play,
  Zap,
  CalendarClock,
  ShieldAlert,
  Flame,
  Check,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RadialGauge } from "@/components/ui/radial-gauge";
import { enterDemoMode } from "@/lib/auth";
import StarBorder from "@/components/reactbits/StarBorder";
import RotatingText from "@/components/reactbits/RotatingText";
import ShinyText from "@/components/reactbits/ShinyText";
import CountUp from "@/components/reactbits/CountUp";
import LightRays from "@/components/reactbits/LightRays";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  const router = useRouter();

  const handleDemo = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <section className="relative overflow-hidden px-4 pb-24 pt-28 sm:pt-32">
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="bg-grid absolute inset-x-0 top-0 h-[680px] opacity-70" />
        <div className="absolute -right-40 top-24 hidden h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(196,58,20,0.13),transparent_65%)] lg:block" />
        <div className="absolute right-16 top-36 hidden h-[360px] w-[360px] rounded-full border border-brand/15 lg:block" />
        <div className="absolute right-32 top-52 hidden h-[296px] w-[296px] rounded-full border border-dashed border-fg/10 lg:block" />
      </div>

      <div className="relative mx-auto max-w-7xl">
        <div className="flex items-center justify-between gap-4 border-y border-fg/15 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          <span className="inline-flex items-center gap-2 text-fg">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" /> The Daily Edition
          </span>
          <span className="hidden md:inline">Vol. 01 · Issue 04 · Executive Intelligence</span>
          <span className="hidden text-subtle sm:inline">Plans your day. Protects your deadlines.</span>
        </div>

        <div className="grid items-end gap-10 pb-2 pt-10 lg:grid-cols-12 lg:gap-8 lg:pt-14">
          <div className="lg:col-span-8">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease }}
              className="flex flex-wrap items-center gap-x-3 gap-y-2"
            >
              <span className="inline-flex items-center gap-2 rounded-md border border-brand/25 bg-brand/[0.07] px-2.5 py-1">
                <Sparkles className="h-3 w-3 text-brand" />
                <ShinyText
                  text="Executive Intelligence"
                  color="#C43A14"
                  shineColor="#F5B08A"
                  speed={3.6}
                  trigger="view"
                  className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em]"
                />
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">
                Priority · Risk · Smart Scheduling
              </span>
            </motion.div>

            <h1 className="mt-7 font-display text-[clamp(3.9rem,9.2vw,8.8rem)] leading-[0.86] tracking-[-0.035em] text-fg">
              <span className="sr-only">Never miss a deadline again.</span>
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease, delay: 0.05 }}
                className="block"
              >
                Never miss
              </motion.span>
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease, delay: 0.13 }}
                className="mt-1 flex flex-wrap items-baseline gap-x-[0.22em]"
              >
                <span>a</span>
                <RotatingText
                  texts={["deadline", "interview", "thesis", "promise"]}
                  rotationInterval={2600}
                  staggerDuration={0.02}
                  splitBy="characters"
                  transition={{ type: "spring", damping: 22, stiffness: 280 }}
                  initial={{ y: "110%", opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: "-120%", opacity: 0 }}
                  mainClassName="inline-flex items-baseline italic text-brand"
                  elementLevelClassName="leading-[0.86]"
                />
              </motion.span>
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease, delay: 0.21 }}
                className="mt-1 block italic text-fg/90"
              >
                again<span className="not-italic text-brand">.</span>
              </motion.span>
            </h1>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease, delay: 0.22 }}
            className="lg:col-span-4 lg:pb-2"
          >
            <div className="border-l-2 border-brand pl-5 sm:pl-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
                A chief of staff, in software
              </p>
              <p className="mt-3 max-w-md text-base leading-relaxed text-muted sm:text-[17px]">
                Pulse is the AI Chief of Staff that runs your day — planning your schedule,
                prioritizing high-leverage work, and predicting missed deadlines before they happen.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <StarBorder
                  as="button"
                  type="button"
                  onClick={handleDemo}
                  theme="dark"
                  backgroundColor="#14110E"
                  textColor="#F2EDE2"
                  borderColor="rgba(20,17,14,0.25)"
                  color="#FF7A4D"
                  trailColor="#F2EDE2"
                  duration={5}
                  thickness={1.25}
                  radius={12}
                  glow={0.8}
                  className="justify-center text-sm font-semibold"
                >
                  <Play className="h-4 w-4" />
                  Explore Live Demo
                  <ArrowRight className="h-4 w-4" />
                </StarBorder>
                <Link
                  href="/login"
                  className={cn(buttonVariants({ size: "lg", variant: "secondary" }), "justify-center")}
                >
                  Sign in with Clerk
                </Link>
              </div>
              <p className="mt-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-subtle">
                1-click live demo workspace · No signup wall · Deterministic + LLM intelligence
              </p>
            </div>
          </motion.div>
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}

function HeroVisual() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 38 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.85, ease, delay: 0.28 }}
      className="relative mx-auto mt-16 max-w-6xl sm:mt-20"
    >
      <div
        aria-hidden="true"
        className="absolute -inset-x-3 bottom-[-14px] top-8 rounded-2xl border border-fg/12 bg-brand/[0.06] sm:-inset-x-5"
      />

      <motion.div
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -left-7 top-24 z-20 hidden w-44 rotate-[-3deg] rounded-xl border border-fg bg-surface p-4 text-left shadow-[5px_5px_0_0_var(--color-fg)] xl:block"
      >
        <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">Productivity</p>
        <p className="mt-1 flex items-baseline gap-2 font-display text-[42px] leading-none tracking-tight text-fg">
          <CountUp to={87} duration={1.8} />
          <span className="font-mono text-xs font-semibold text-low">+12</span>
        </p>
        <p className="mt-1.5 text-[11px] text-muted">this week · personal best</p>
      </motion.div>

      <motion.div
        animate={{ y: [0, 9, 0] }}
        transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -right-7 bottom-16 z-20 hidden w-40 rotate-[2.5deg] rounded-xl border border-fg bg-[#F2C14E] p-4 text-left text-ink shadow-[5px_5px_0_0_var(--color-fg)] xl:block"
      >
        <p className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/65">
          <Flame className="h-3 w-3" /> Streak
        </p>
        <p className="mt-1 flex items-baseline gap-1.5 font-display text-[42px] leading-none tracking-tight">
          <CountUp to={12} duration={1.8} />
          <span className="font-mono text-xs font-semibold">days</span>
        </p>
        <p className="mt-1.5 text-[11px] text-ink/65">shipping every day</p>
      </motion.div>

      <div className="relative overflow-hidden rounded-2xl border border-fg bg-ink text-bg shadow-[10px_10px_0_0_var(--color-brand)]">
        <div className="pointer-events-none absolute inset-0 opacity-55" aria-hidden="true">
          <LightRays
            raysOrigin="top-right"
            raysColor="#FF7A4D"
            raysSpeed={0.5}
            lightSpread={0.65}
            rayLength={1.2}
            rayDensity={0.9}
            tilt={-8}
            glow={0.85}
            haze={0.3}
            intensity={0.9}
            pulsating={false}
            noiseAmount={0}
          />
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3 border-b border-bg/10 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-brand-bright" />
              <span className="h-2 w-2 rounded-full bg-[#F2C14E]/80" />
              <span className="h-2 w-2 rounded-full bg-bg/25" />
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-bg/50">
              Pulse / Command Center
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-bg/45">
            Mon · 09:41
          </span>
        </div>

        <div className="relative z-10 grid gap-4 p-4 sm:p-5 lg:grid-cols-[1.45fr_1fr]">
          <div className="rounded-xl border border-bg/10 bg-bg/[0.025] p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-display text-[24px] leading-tight tracking-tight text-bg">
                  Today · AI-generated plan
                </p>
                <p className="mt-0.5 text-xs text-bg/50">
                  Built around 3 meetings &amp; 2 critical deadlines
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-brand-bright/35 bg-brand-bright/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-brand-bright">
                <Zap className="h-3 w-3" /> Optimized
              </span>
            </div>
            <div className="space-y-2">
              {SCHEDULE.map((s, i) => (
                <motion.div
                  key={s.label}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.55 + i * 0.08, ease }}
                  className="flex items-center gap-3 rounded-xl border border-bg/10 bg-bg/[0.045] px-3 py-2.5"
                >
                  <span className="w-11 shrink-0 font-mono text-[10px] tabular-nums text-bg/45">{s.time}</span>
                  <span className={cn("h-7 w-1 shrink-0 rounded-full", s.bar)} />
                  <span className="flex-1 truncate text-sm text-bg/90">{s.label}</span>
                  {s.tag && (
                    <span className={cn("rounded px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-wide", s.tagCls)}>
                      {s.tag}
                    </span>
                  )}
                </motion.div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="relative flex flex-1 flex-col items-center justify-center rounded-xl border border-fg/10 bg-bg p-4 text-center text-fg shadow-[inset_0_1px_0_rgb(255_255_255_/_0.8)] sm:p-5">
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-critical">
                <ShieldAlert className="h-3.5 w-3.5" /> Deadline Radar
              </div>
              <RadialGauge value={77} size={142} stroke={10} sublabel="miss risk" className="my-2" />
              <p className="max-w-[240px] font-display text-[20px] leading-snug text-fg">
                DS Assignment 3 <span className="text-muted">— start now or it slips.</span>
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-critical/20 bg-critical/[0.06] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-critical">
                <span className="h-1.5 w-1.5 rounded-full bg-critical" /> 6h work · 2h free
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-bg/10 bg-bg/[0.045] px-4 py-3 text-xs text-bg/65">
              <CalendarClock className="h-5 w-5 shrink-0 text-[#F2C14E]" />
              <p>
                Pulse moved <span className="font-medium text-bg">DP prep</span> to tonight to protect
                your deadline.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-bg/10 px-4 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-bg/40 sm:px-5">
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3 w-3 text-[#7BDCB5]" /> 3 deep-work blocks protected
          </span>
          <span>Risk recalculated in real time</span>
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-fg/15 pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">
        <span>Fig. 01 — The morning edition</span>
        <span>Fully interactive workspace · no signup</span>
      </div>
    </motion.div>
  );
}

const SCHEDULE = [
  {
    time: "09:00",
    label: "Team standup",
    bar: "bg-[#6B9BFF]",
    tag: "MEETING",
    tagCls: "bg-[#6B9BFF]/15 text-[#9BBDFF]",
  },
  {
    time: "09:30",
    label: "Deep work — DS Assignment 3",
    bar: "bg-[#FF7A4D]",
    tag: "RESCUE",
    tagCls: "bg-[#FF7A4D]/15 text-[#FF9E7F]",
  },
  {
    time: "11:00",
    label: "Algorithms lecture",
    bar: "bg-[#F2C14E]",
    tag: "FOCUS",
    tagCls: "bg-[#F2C14E]/15 text-[#F2C14E]",
  },
  {
    time: "13:30",
    label: "Interview prep — DP",
    bar: "bg-[#E6A23C]",
    tag: "PRIORITY",
    tagCls: "bg-[#E6A23C]/15 text-[#EBB765]",
  },
  {
    time: "15:15",
    label: "Recovery break",
    bar: "bg-[#7BDCB5]",
    tag: "BREAK",
    tagCls: "bg-[#7BDCB5]/15 text-[#7BDCB5]",
  },
];
