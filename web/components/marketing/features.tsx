"use client";

import type { CSSProperties } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  CalendarClock,
  Check,
  Flame,
  LockKeyhole,
  MessageSquareText,
  Mic,
  ShieldAlert,
  Target,
  Timer,
  Zap,
} from "lucide-react";
import { Reveal } from "./reveal";
import { RadialGauge } from "@/components/ui/radial-gauge";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import BorderGlow from "@/components/reactbits/BorderGlow";
import { cn } from "@/lib/utils";

const SPOTLIGHT_STYLE = {
  "--spotlight-card-surface": "#0a0c0e",
  "--spotlight-card-border": "rgba(243,238,227,0.10)",
  "--spotlight-card-shadow": "0 30px 60px -50px #000",
} as CSSProperties;

const MODULES = [
  {
    icon: Timer,
    title: "Focus guard",
    body: "Pinned deep-work blocks, protected from meetings, messages and your own worst instincts.",
    detail: "3 blocks · 4.2h today",
    tone: "text-brand-2",
  },
  {
    icon: Flame,
    title: "Habit telemetry",
    body: "Streaks and weekly density for the routines that hold everything else together.",
    detail: "12-day streak · 86%",
    tone: "text-brand-3",
  },
  {
    icon: Target,
    title: "Goal autopsies",
    body: "Big outcomes become dated milestones, then daily work. Pulse measures the gap weekly.",
    detail: "4 goals · 2 on pace",
    tone: "text-brand-bright",
  },
];

const ALSO = [
  { icon: MessageSquareText, label: "Jarvis chat", note: "Plain-language control" },
  { icon: Mic, label: "Voice capture", note: "Speak. It schedules." },
  { icon: Bell, label: "Context nudges", note: "“Start now or it slips”" },
  { icon: BarChart3, label: "Weekly autopsy", note: "Focus, completion, drift" },
  { icon: CalendarClock, label: "Calendar sync", note: "Real meetings, real gaps" },
  { icon: Zap, label: "Google Tasks", note: "Two-way, near-live" },
];

/**
 * Capability sheet: one live risk instrument, two working modules, and a
 * compact index of the rest. Deliberately not an eight-card grid.
 */
export function Features() {
  return (
    <section id="features" className="relative scroll-mt-24 overflow-hidden bg-ink px-5 py-24 text-paper sm:px-8 sm:py-28">
      <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-40" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -left-32 top-1/4 h-[480px] w-[480px] rounded-full bg-brand/[0.08] blur-[130px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1500px]">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 border-t border-paper/15 pt-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-brand">
                02 / Capability sheet
              </p>
              <h2 className="mt-4 max-w-3xl font-display text-[clamp(2.8rem,5.7vw,5.6rem)] leading-[0.88] tracking-[-0.04em] text-paper">
                An AI that <em className="text-brand-bright">acts</em>,
                <br />
                not one that reminds.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-paper/50 md:pb-1.5">
              Passive reminders get ignored. Pulse reads the calendar, does the math, and
              intervenes before a deadline becomes a crisis.
            </p>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-4 lg:grid-cols-12">
          {/* Lead instrument */}
          <Reveal className="lg:col-span-7">
            <BorderGlow
              backgroundColor="#0a0c0e"
              borderRadius={8}
              glowColor="20 100 60"
              glowRadius={54}
              glowIntensity={1.1}
              coneSpread={30}
              colors={["#ff5a1f", "#e5b454", "#c6f26b"]}
              fillOpacity={0.3}
              className="h-full p-0"
            >
              <div className="relative flex h-full flex-col p-6 sm:p-8">
                <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-35" aria-hidden="true" />
                <div className="relative flex items-start justify-between gap-4">
                  <span className="inline-flex items-center gap-2 border border-brand/40 bg-brand/[0.09] px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-brand-bright">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Module 01 · Deadline radar
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-paper/30">
                    Live · recalcs 4×/day
                  </span>
                </div>

                <div className="relative mt-8 flex flex-col gap-7 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <h3 className="max-w-md font-display text-[clamp(2rem,3.2vw,3rem)] leading-[0.95] tracking-[-0.03em] text-paper">
                      It sees the collision <em className="text-brand-bright">before you do.</em>
                    </h3>
                    <p className="mt-4 max-w-md text-sm leading-relaxed text-paper/55">
                      Every task gets a miss-risk score: work remaining versus the free time
                      genuinely left on your calendar. When the math turns, Pulse says so in
                      plain language — and proposes the fix.
                    </p>

                    <div className="mt-6 inline-flex items-center gap-3 border border-brand/25 bg-brand/[0.07] px-3 py-2.5">
                      <span className="grid h-7 w-7 shrink-0 place-items-center bg-brand text-ink">
                        <Zap className="h-3.5 w-3.5" />
                      </span>
                      <p className="text-xs leading-snug text-paper/70">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-brand-bright">
                          92% risk ·
                        </span>{" "}
                        6h of work, 2h free.{" "}
                        <span className="text-paper">“Start now — I’ll clear your evening.”</span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 self-center border border-paper/12 bg-ink p-3">
                    <RadialGauge value={92} size={172} stroke={9} sublabel="miss risk" />
                    <div className="mt-1 flex items-center justify-between border-t border-paper/10 px-1 pt-2 font-mono text-[7px] uppercase tracking-[0.14em] text-paper/30">
                      <span>DS-3</span>
                      <span className="text-brand-bright">critical</span>
                    </div>
                  </div>
                </div>

                <div className="relative mt-6 grid grid-cols-3 divide-x divide-paper/10 border-y border-paper/10 py-2.5">
                  {[
                    { k: "urgency", v: "0.82" },
                    { k: "effort", v: "5.3h" },
                    { k: "free", v: "3.6h" },
                  ].map((m, i) => (
                    <div key={m.k} className={i === 0 ? "pr-3" : "px-3"}>
                      <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-paper/25">{m.k}</p>
                      <p className="mt-0.5 font-mono text-[15px] tabular-nums text-paper/75">{m.v}</p>
                    </div>
                  ))}
                </div>

                <div className="relative mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 pt-4 font-mono text-[8px] uppercase tracking-[0.14em] text-paper/30">
                  <span>Inputs · tasks + calendar + effort history</span>
                  <span className="inline-flex items-center gap-1.5 text-brand-2">
                    <span className="h-1 w-1 rounded-full bg-brand-2" />
                    Always on
                  </span>
                </div>
              </div>
            </BorderGlow>
          </Reveal>

          {/* Side modules */}
          <div className="grid gap-4 lg:col-span-5">
            <Reveal i={1}>
              <SpotlightCard
                theme="dark"
                spotlightColor="#FF7A4D"
                intensity={0.13}
                spotlightSize={260}
                softness={0.75}
                borderGlow={0.5}
                proximity={100}
                shape="beam"
                grain={0.1}
                style={SPOTLIGHT_STYLE}
                className="flex h-full flex-col p-6 sm:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-brand-2">
                    <MessageSquareText className="h-3.5 w-3.5" />
                    Module 02 · Jarvis
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-paper/25">
                    Cmd + K
                  </span>
                </div>
                <p className="mt-5 font-display text-[clamp(1.6rem,2.4vw,2rem)] leading-[1.05] tracking-tight text-paper">
                  “Plan my week — two assignments, an interview, an exam.”
                </p>
                <div className="mt-4 border-l-2 border-brand/60 pl-3">
                  <p className="text-[13px] leading-relaxed text-paper/55">
                    <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-brand-bright">
                      Pulse →
                    </span>{" "}
                    “Done. 14 focus blocks, Monday is protected, the exam gets three
                    deep-work mornings.”
                  </p>
                </div>
                <div className="mt-auto flex items-center gap-1.5 border-t border-paper/10 pt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-paper/25">
                  <span className="h-1 w-1 rounded-full bg-brand-2" />
                  Creates, completes, reschedules, navigates
                </div>
              </SpotlightCard>
            </Reveal>

            <Reveal i={2}>
              <SpotlightCard
                theme="dark"
                spotlightColor="#E5B454"
                intensity={0.12}
                spotlightSize={240}
                softness={0.75}
                borderGlow={0.45}
                proximity={100}
                style={SPOTLIGHT_STYLE}
                className="flex h-full flex-col p-6 sm:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-brand-3">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Module 03 · Scheduler
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-paper/25">
                    Rebuilt 09:41
                  </span>
                </div>
                <h3 className="mt-4 font-display text-[26px] leading-tight tracking-tight text-paper">
                  The day rebuilds itself.
                </h3>
                <div className="mt-4 space-y-1.5">
                  {[
                    { time: "09:00", label: "Standup", w: "w-[34%]", tone: "bg-medium" },
                    { time: "09:30", label: "Deep work · DS-3", w: "w-[82%]", tone: "bg-brand" },
                    { time: "11:00", label: "Algorithms", w: "w-[54%]", tone: "bg-brand-3" },
                    { time: "13:30", label: "Interview prep", w: "w-[62%]", tone: "bg-brand-2" },
                  ].map((row) => (
                    <div key={row.time} className="flex items-center gap-2.5">
                      <span className="w-9 shrink-0 font-mono text-[9px] tabular-nums text-paper/30">
                        {row.time}
                      </span>
                      <div className="relative h-4 flex-1 overflow-hidden bg-paper/[0.04]">
                        <span className={cn("absolute inset-y-0 left-0", row.w, row.tone, "opacity-70")} />
                      </div>
                      <span className="w-24 shrink-0 truncate text-[10px] text-paper/45">{row.label}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 border-t border-paper/10 pt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-paper/25">
                  Unfinished work carries forward, automatically
                </p>
              </SpotlightCard>
            </Reveal>
          </div>
        </div>

        {/* Secondary modules */}
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {MODULES.map((m, i) => (
            <Reveal key={m.title} i={i + 1} className="h-full">
              <SpotlightCard
                theme="dark"
                spotlightColor={i === 0 ? "#C6F26B" : i === 1 ? "#E5B454" : "#FF8A5C"}
                intensity={0.11}
                spotlightSize={220}
                softness={0.8}
                borderGlow={0.4}
                proximity={90}
                style={SPOTLIGHT_STYLE}
                className="flex h-full flex-col p-5 sm:p-6"
              >
                <div className="flex items-start justify-between">
                  <span className="grid h-9 w-9 place-items-center border border-paper/12 bg-paper/[0.03]">
                    <m.icon className={cn("h-4 w-4", m.tone)} />
                  </span>
                  <span className="font-mono text-[8px] tracking-[0.14em] text-paper/25">
                    0{i + 4}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-[24px] leading-tight tracking-tight text-paper">
                  {m.title}
                </h3>
                <p className="mt-2 flex-1 text-[13px] leading-relaxed text-paper/50">{m.body}</p>
                <div className="mt-4 flex items-center justify-between border-t border-paper/10 pt-3">
                  <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-paper/35">
                    {m.detail}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-paper/25" />
                </div>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>

        {/* Index of the rest */}
        <Reveal>
          <div className="mt-12 border-t border-paper/12 pt-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-paper/35">
                Also in the case
              </p>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-paper/20">
                06 auxiliary instruments
              </p>
            </div>
            <div className="mt-4 grid gap-px border border-paper/10 bg-paper/10 sm:grid-cols-2 lg:grid-cols-3">
              {ALSO.map((item) => (
                <div
                  key={item.label}
                  className="group flex items-center gap-3 bg-ink px-4 py-3 transition-colors hover:bg-paper/[0.035]"
                >
                  <item.icon className="h-3.5 w-3.5 shrink-0 text-brand/70" />
                  <span className="text-[13px] font-medium text-paper/75">{item.label}</span>
                  <span className="ml-auto hidden font-mono text-[8px] uppercase tracking-[0.1em] text-paper/25 sm:block">
                    {item.note}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        {/* Privacy strip */}
        <Reveal>
          <div className="mt-10 flex flex-col justify-between gap-5 border border-paper/12 bg-paper/[0.035] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-start gap-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center border border-paper/15 bg-ink text-brand">
                <LockKeyhole className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-[20px] leading-tight tracking-tight text-paper">
                  Private by default. <em className="text-brand-bright">Yours by design.</em>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-paper/45">
                  Your tasks and calendar are used to build your plan — never to train shared models.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {["Row-scoped storage", "Session-secured auth", "No model training"].map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 border border-paper/12 px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.1em] text-paper/45"
                >
                  <Check className="h-2.5 w-2.5 text-brand-2" />
                  {item}
                </span>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
