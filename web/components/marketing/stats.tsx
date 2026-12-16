"use client";

import { Reveal } from "./reveal";
import CountUp from "@/components/reactbits/CountUp";
import { ArrowDownRight } from "lucide-react";

const STATS = [
  { to: 94, suffix: "%", decimals: 0, label: "of deadlines met after two weeks", note: "self-reported, 2026 beta" },
  { to: 5.2, suffix: "h", decimals: 1, label: "focus time reclaimed every week", note: "median, n=42" },
  { to: 60, suffix: "s", decimals: 0, label: "from brain-dump to a full week, planned", note: "local engine" },
  { to: 0, suffix: "", decimals: 0, label: "deadline reminders left in your head", note: "the point" },
];

const CONTRASTS = [
  ["Passive reminders", "Active intervention"],
  ["A list of everything", "A ranked plan for today"],
  ["“Due tomorrow”", "“Start now, or it slips”"],
];

export function Stats() {
  return (
    <section className="relative overflow-hidden bg-paper text-ink">
      <div
        className="pointer-events-none absolute inset-0 paper-lines opacity-70"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-10 top-0 hidden select-none font-display text-[16vw] leading-none tracking-[-0.06em] text-ink/[0.045] lg:block"
        aria-hidden="true"
      >
        00
      </div>

      <div className="relative mx-auto max-w-[1500px] px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <div className="flex flex-col justify-between gap-5 border-t-2 border-ink pt-4 sm:flex-row sm:items-end">
            <div className="flex items-baseline gap-4">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-brand-ink">
                01 / The premise
              </span>
              <span className="hidden h-px w-16 bg-ink/20 sm:block" />
            </div>
            <p className="max-w-xs font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-ink/65">
              Less time firefighting.
              <br />
              More work finished before it is due.
            </p>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-12 lg:grid-cols-12 lg:gap-10">
          <Reveal className="lg:col-span-7">
            <h2 className="max-w-3xl font-display text-[clamp(2.8rem,5.6vw,5.4rem)] leading-[0.9] tracking-[-0.035em]">
              Less firefighting.
              <br />
              More <em className="text-brand-ink">finished</em> work.
            </h2>

            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-ink/65">
              A to-do list tells you what exists. Pulse tells you what happens next —
              then makes room for it. It reads the calendar, scores the risk, and
              rebuilds the week the moment reality changes.
            </p>

            <div className="mt-9 border border-ink/15">
              <div className="flex items-center justify-between border-b border-ink/15 bg-ink/[0.03] px-4 py-2">
                <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink/65">
                  Conventional planner
                </span>
                <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-brand-ink">
                  Pulse
                </span>
              </div>
              {CONTRASTS.map(([bad, good]) => (
                <div
                  key={bad}
                  className="grid grid-cols-2 items-center border-b border-ink/10 last:border-0"
                >
                  <span className="border-r border-ink/10 px-4 py-2.5 text-[13px] text-ink/60 line-through decoration-ink/25">
                    {bad}
                  </span>
                  <span className="px-4 py-2.5 text-[13px] font-medium text-ink">
                    {good}
                  </span>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal i={1} className="lg:col-span-5">
            <div className="grid grid-cols-2 gap-px border border-ink/15 bg-ink/15">
              {STATS.map((s, i) => (
                <div key={s.label} className="group relative bg-paper px-4 py-6 sm:px-6 sm:py-8">
                  <span className="font-mono text-[8px] tracking-[0.16em] text-ink/55">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="mt-5 font-mono text-[clamp(2.1rem,3.4vw,3.2rem)] leading-none tracking-[-0.06em] tabular-nums text-ink">
                    <CountUp
                      to={s.to}
                      from={0}
                      suffix={s.suffix}
                      decimals={s.decimals}
                      delay={i * 0.08}
                      duration={1.8}
                    />
                  </div>
                  <p className="mt-4 min-h-9 text-[12px] leading-snug text-ink/60">{s.label}</p>
                  <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-ink/55">
                    {s.note}
                  </p>
                  <span
                    aria-hidden="true"
                    className="absolute right-3 top-3 h-1.5 w-1.5 bg-brand opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </div>
              ))}
            </div>

            <a
              href="#features"
              className="mt-5 inline-flex min-h-9 items-center gap-2 py-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-ink/70 transition hover:text-brand-ink"
            >
              Read the capability sheet
              <ArrowDownRight className="h-3.5 w-3.5" />
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
