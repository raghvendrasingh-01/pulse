"use client";

import { Reveal } from "./reveal";
import CountUp from "@/components/reactbits/CountUp";

const STATS = [
  {
    to: 94,
    suffix: "%",
    decimals: 0,
    label: "of deadlines met after two weeks",
  },
  {
    to: 5.2,
    suffix: "h",
    decimals: 1,
    label: "focus time reclaimed every week",
  },
  {
    to: 60,
    suffix: "s",
    decimals: 0,
    label: "to a full week, planned around real life",
  },
  {
    to: 0,
    suffix: "",
    decimals: 0,
    label: "reminders you have to keep in your head",
  },
];

export function Stats() {
  return (
    <section className="px-4 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl">
        <Reveal>
          <div className="flex flex-col justify-between gap-5 border-t-2 border-fg pt-5 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
                By the numbers
              </p>
              <h2 className="mt-2 font-display text-3xl leading-none tracking-tight text-fg sm:text-4xl">
                The bottom line<span className="text-brand">.</span>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-muted sm:text-right">
              Less time firefighting. More of your best work, finished before it is due.
            </p>
          </div>
        </Reveal>

        <Reveal i={1}>
          <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-fg/15 bg-fg/15 lg:grid-cols-4">
            {STATS.map((s, i) => (
              <div key={s.label} className="relative bg-bg-elevated px-5 py-7 sm:px-7 sm:py-9">
                <span className="font-mono text-[10px] tracking-[0.16em] text-subtle/80">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="mt-5 font-display text-[56px] leading-[0.82] tracking-[-0.03em] text-fg sm:text-[68px]">
                  <CountUp
                    to={s.to}
                    from={0}
                    suffix={s.suffix}
                    decimals={s.decimals}
                    delay={i * 0.08}
                    duration={1.8}
                    className="font-display"
                  />
                </div>
                <div className="mt-4 flex items-start gap-2">
                  <span className="mt-2 h-px w-4 shrink-0 bg-brand" aria-hidden="true" />
                  <p className="max-w-[180px] text-[13px] leading-snug text-muted">{s.label}</p>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
