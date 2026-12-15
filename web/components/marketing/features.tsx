"use client";

import type { CSSProperties } from "react";
import {
  ShieldAlert,
  CalendarClock,
  MessageSquareText,
  Target,
  Flame,
  BarChart3,
  Mic,
  Bell,
  BrainCircuit,
  ArrowUpRight,
  LockKeyhole,
} from "lucide-react";
import { Reveal } from "./reveal";
import { RadialGauge } from "@/components/ui/radial-gauge";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import LightRays from "@/components/reactbits/LightRays";
import { cn } from "@/lib/utils";

const SPOTLIGHT_STYLE = {
  "--spotlight-card-surface": "var(--color-surface)",
  "--spotlight-card-border": "var(--color-border)",
  "--spotlight-card-shadow":
    "inset 0 1px 0 rgb(255 255 255 / 0.75), 0 22px 44px -36px rgb(25 21 16 / 0.38)",
} as CSSProperties;

const FEATURES = [
  {
    icon: CalendarClock,
    title: "Smart Scheduler",
    body: "Auto-builds your day around meetings and free slots, with focus blocks and real breaks. Regenerate in one tap.",
    tone: "text-brand",
  },
  {
    icon: MessageSquareText,
    title: "AI Planner Chat",
    body: "“Plan my week — two assignments, an interview, and an exam.” Get a full daily plan back in seconds.",
    tone: "text-medium",
  },
  {
    icon: BrainCircuit,
    title: "Accountability Coach",
    body: "Checks in, reschedules what slipped, breaks big tasks down, and keeps you moving — kindly but relentlessly.",
    tone: "text-high",
  },
  {
    icon: Target,
    title: "Goal Planner",
    body: "“Crack a Google internship” becomes a milestone roadmap with a daily plan you will actually follow.",
    tone: "text-low",
  },
  {
    icon: Flame,
    title: "Habits & Streaks",
    body: "Track coding, reading, workouts and more. Streaks and weekly graphs keep momentum visible.",
    tone: "text-critical",
  },
  {
    icon: BarChart3,
    title: "Productivity Analytics",
    body: "Focus hours, completion rate, missed deadlines and sharp recommendations to improve every week.",
    tone: "text-brand-2",
  },
  {
    icon: Bell,
    title: "Smart Reminders",
    body: "Not “due tomorrow.” Instead: “2h on YouTube today — start in 30 minutes or you’ll miss it.”",
    tone: "text-high",
  },
  {
    icon: Mic,
    title: "Voice Capture",
    body: "“Remind me to finish my assignment tomorrow evening.” Pulse turns it into a scheduled, prioritized task.",
    tone: "text-medium",
  },
];

/**
 * Editorial bento feature grid. The lead card (Deadline Prediction) spans two
 * columns and shows a live gauge; the rest use React Bits spotlight cards.
 */
export function Features() {
  return (
    <section id="features" className="relative px-4 py-24 sm:py-28">
      <div className="mx-auto max-w-7xl">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 border-t-2 border-fg pt-5 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
                01 / Capabilities
              </p>
              <h2 className="mt-3 max-w-2xl font-display text-4xl leading-[0.95] tracking-tight text-fg sm:text-6xl">
                An AI that <em className="text-brand">acts</em>,
                <br />
                not just reminds.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted md:pb-1.5">
              Passive reminders get ignored. Pulse reads your calendar, does the math, and
              intervenes before a deadline turns into a crisis.
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {/* Lead feature — spans 2 cols */}
          <Reveal className="md:col-span-2">
            <div className="relative h-full overflow-hidden rounded-2xl border border-ink bg-ink p-6 text-bg shadow-[6px_6px_0_0_var(--color-brand)] sm:p-8">
              <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-50" aria-hidden="true" />
              <div className="pointer-events-none absolute inset-0 opacity-55" aria-hidden="true">
                <LightRays
                  raysOrigin="top-right"
                  raysColor="#FF7A4D"
                  raysSpeed={0.45}
                  lightSpread={0.65}
                  rayLength={1.15}
                  rayDensity={0.9}
                  tilt={-8}
                  glow={0.85}
                  haze={0.3}
                  intensity={0.85}
                  pulsating={false}
                  noiseAmount={0}
                />
              </div>
              <div className="relative flex h-full flex-col gap-7 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <span className="inline-flex items-center gap-2 rounded-md border border-brand-bright/35 bg-brand-bright/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-bright">
                    <ShieldAlert className="h-3.5 w-3.5" /> Deadline Prediction
                  </span>
                  <h3 className="mt-5 font-display text-3xl leading-[0.98] tracking-tight text-bg sm:text-[40px]">
                    Risk scored before you <em className="text-brand-bright">fall behind.</em>
                  </h3>
                  <p className="mt-3 max-w-md text-sm leading-relaxed text-bg/65">
                    Pulse compares work remaining against the free time actually left on your
                    calendar and gives every deadline a live miss-risk score — with a plan to fix it.
                  </p>
                  <div className="mt-5 rounded-xl border border-bg/12 bg-bg/[0.055] p-3.5 text-xs leading-relaxed text-bg/65">
                    <span className="font-mono font-semibold uppercase tracking-wide text-brand-bright">
                      92% risk
                    </span>{" "}
                    · 6h of work, 2h free before tomorrow.{" "}
                    <span className="text-bg">“Start immediately — I’ll clear your evening.”</span>
                  </div>
                </div>
                <div className="shrink-0 self-center rounded-full border border-bg/10 bg-bg p-2.5 text-fg shadow-[4px_4px_0_0_rgba(255,122,77,0.35)]">
                  <RadialGauge value={92} size={158} stroke={11} sublabel="miss risk" />
                </div>
              </div>
            </div>
          </Reveal>

          {FEATURES.map((feature, i) => (
            <Reveal key={feature.title} i={Math.min(i + 1, 4)} className="h-full">
              <FeatureCard {...feature} n={i + 2} />
            </Reveal>
          ))}

          <Reveal className="h-full md:col-span-2">
            <div className="flex h-full flex-col justify-between gap-6 rounded-2xl border border-fg/15 bg-[#EAE2D2] p-6 sm:flex-row sm:items-center sm:p-8">
              <div className="flex items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-fg/15 bg-surface text-brand shadow-[3px_3px_0_0_var(--color-fg)]">
                  <LockKeyhole className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-[28px] leading-[1.02] tracking-tight text-fg">
                    Private by default. <em>Yours by design.</em>
                  </h3>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                    Your tasks and calendar stay yours. Pulse uses them to build your plan —
                    never to train shared models.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 sm:max-w-[190px] sm:flex-col">
                {["Row-scoped storage", "Clerk-secured auth", "No model training"].map((item) => (
                  <span
                    key={item}
                    className="inline-flex w-fit items-center gap-1.5 rounded-md border border-fg/15 bg-bg-elevated px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-muted"
                  >
                    <span className="h-1 w-1 rounded-full bg-brand-2" /> {item}
                  </span>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  body,
  tone,
  n,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
  tone: string;
  n: number;
}) {
  return (
    <SpotlightCard
      theme="light"
      spotlightColor="#C43A14"
      intensity={0.16}
      spotlightSize={280}
      softness={0.75}
      borderGlow={0.6}
      proximity={90}
      grain={0.16}
      style={SPOTLIGHT_STYLE}
      className="group flex h-full flex-col p-6 transition-transform duration-300 motion-safe:hover:-translate-y-1"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-bg-elevated transition-colors group-hover:border-brand/30 group-hover:bg-brand/[0.08]">
          <Icon className={cn("h-5 w-5", tone)} />
        </span>
        <span className="font-mono text-[10px] tracking-[0.14em] text-subtle/75">
          {String(n).padStart(2, "0")}
        </span>
      </div>
      <h3 className="mt-5 font-display text-[24px] leading-tight tracking-tight text-fg">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{body}</p>
      <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-3.5">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Included</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" />
      </div>
    </SpotlightCard>
  );
}
