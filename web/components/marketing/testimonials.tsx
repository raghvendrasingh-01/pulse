"use client";

import { Quote, ArrowUpRight } from "lucide-react";
import { Reveal } from "./reveal";
import { cn } from "@/lib/utils";

const QUOTES = [
  {
    quote:
      "I stopped pulling all-nighters. Pulse flagged my thesis chapter as 88% at-risk four days early and rebuilt my week around it.",
    name: "Aisha K.",
    role: "PhD researcher · Cambridge",
    initials: "AK",
    channel: "TX-01",
    time: "04:12",
    featured: true,
  },
  {
    quote:
      "It feels like having a chief of staff. I dump everything in the command bar and it hands me back a plan I actually follow.",
    name: "Marco B.",
    role: "Founder · seed-stage",
    initials: "MB",
    channel: "TX-02",
    time: "09:38",
    featured: false,
  },
  {
    quote:
      "The deadline radar is genuinely scary-good. It caught two client deliverables I’d underestimated by hours.",
    name: "Priya S.",
    role: "Staff product designer",
    initials: "PS",
    channel: "TX-03",
    time: "16:05",
    featured: false,
  },
];

export function Testimonials() {
  return (
    <section
      id="notes"
      className="relative scroll-mt-24 overflow-hidden bg-ink px-5 py-24 text-paper sm:px-8 sm:py-28"
    >
      <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-35" aria-hidden="true" />
      <div
        className="pointer-events-none absolute right-0 top-0 h-[420px] w-[420px] rounded-full bg-brand/[0.08] blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1500px]">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 border-t border-paper/15 pt-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-brand">
                04 / Field notes
              </p>
              <h2 className="mt-4 max-w-3xl font-display text-[clamp(2.8rem,5.7vw,5.6rem)] leading-[0.88] tracking-[-0.04em] text-paper">
                People stop
                <br />
                <em className="text-brand-bright">dropping the ball.</em>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-paper/50 md:pb-1.5">
              Students, founders, and operators who would rather ship than juggle.
              Unedited notes from the beta.
            </p>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-4 lg:grid-cols-12">
          {QUOTES.filter((q) => q.featured).map((q) => (
            <Reveal key={q.name} className="lg:col-span-7">
              <figure className="relative flex h-full flex-col overflow-hidden border border-paper/12 bg-paper/[0.03] p-6 sm:p-9">
                <div className="pointer-events-none absolute right-5 top-5 h-24 w-24 rounded-full border border-paper/[0.08]" />
                <div className="pointer-events-none absolute right-10 top-10 h-12 w-12 rounded-full border border-brand/25" />
                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.18em] text-brand-bright">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand animate-blink" />
                    Transmission {q.channel} · verified
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-paper/30">
                    {q.time} local
                  </span>
                </div>

                <Quote className="mt-10 h-7 w-7 text-brand/40" aria-hidden="true" />
                <blockquote className="mt-4 font-display text-[clamp(1.8rem,3.1vw,2.75rem)] leading-[1.06] tracking-[-0.025em] text-paper">
                  “{q.quote}”
                </blockquote>

                <figcaption className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-paper/10 pt-5">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center bg-brand font-mono text-[11px] font-semibold text-ink">
                      {q.initials}
                    </span>
                    <div>
                      <div className="text-sm font-semibold tracking-[-0.01em] text-paper">{q.name}</div>
                      <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-paper/35">
                        {q.role}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.14em] text-paper/35">
                    Signal
                    {[0, 1, 2, 3, 4].map((i) => (
                      <span key={i} className="h-3 w-1 bg-brand-2" style={{ opacity: 1 - i * 0.12 }} />
                    ))}
                    <span className="ml-1 text-brand-2">5.0</span>
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          ))}

          <div className="grid gap-4 lg:col-span-5">
            {QUOTES.filter((q) => !q.featured).map((q, i) => (
              <Reveal key={q.name} i={i + 1}>
                <figure className="group flex h-full flex-col border border-paper/10 bg-ink-2 p-5 transition-colors hover:border-brand/30 sm:p-6">
                  <div className="flex items-center justify-between gap-3 font-mono text-[8px] uppercase tracking-[0.16em]">
                    <span className="text-paper/30">Note {q.channel}</span>
                    <span className="inline-flex items-center gap-1.5 text-brand-2">
                      <span className="h-1 w-1 rounded-full bg-brand-2" />
                      clean signal
                    </span>
                  </div>
                  <blockquote className="mt-4 flex-1 text-[14px] leading-relaxed text-paper/70">
                    “{q.quote}”
                  </blockquote>
                  <figcaption className="mt-4 flex items-center justify-between gap-3 border-t border-paper/10 pt-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "grid h-7 w-7 place-items-center font-mono text-[9px] font-semibold",
                          i === 0 ? "bg-brand-3 text-ink" : "bg-paper/10 text-paper"
                        )}
                      >
                        {q.initials}
                      </span>
                      <div>
                        <p className="text-[12px] font-semibold text-paper">{q.name}</p>
                        <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-paper/30">
                          {q.role}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-paper/25 transition group-hover:text-brand" />
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>

        <Reveal>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-paper/12 pt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-paper/30">
            <span>Field notes collected from the 2026 beta</span>
            <span>No incentives · no edits · initials only</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
