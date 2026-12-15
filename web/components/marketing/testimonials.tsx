"use client";

import { Star } from "lucide-react";
import { Reveal } from "./reveal";
import { cn } from "@/lib/utils";

const QUOTES = [
  {
    quote:
      "I stopped pulling all-nighters. Pulse flagged my thesis chapter as 88% at-risk four days early and rebuilt my week around it.",
    name: "Aisha K.",
    role: "PhD researcher, Cambridge",
    initials: "AK",
    featured: true,
  },
  {
    quote:
      "It feels like having a chief of staff. I dump everything in the command bar and it hands me back a plan I actually follow.",
    name: "Marco B.",
    role: "Founder, seed-stage startup",
    initials: "MB",
    featured: false,
  },
  {
    quote:
      "The deadline radar is genuinely scary-good. It caught two client deliverables I’d underestimated by hours.",
    name: "Priya S.",
    role: "Staff product designer",
    initials: "PS",
    featured: false,
  },
];

export function Testimonials() {
  return (
    <section className="px-4 py-24 sm:py-28">
      <div className="mx-auto max-w-7xl">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 border-t-2 border-fg pt-5 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
                03 / Field notes
              </p>
              <h2 className="mt-3 max-w-2xl font-display text-4xl leading-[0.95] tracking-tight text-fg sm:text-6xl">
                People stop <em className="text-brand">dropping the ball.</em>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-muted md:pb-1.5">
              Built for students, founders, and operators who would rather ship than juggle.
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {QUOTES.map((q, i) => (
            <Reveal key={q.name} i={i} className="h-full">
              <figure
                className={cn(
                  "relative flex h-full flex-col overflow-hidden rounded-2xl p-6 sm:p-7",
                  q.featured
                    ? "border border-ink bg-ink text-bg shadow-[6px_6px_0_0_var(--color-brand)]"
                    : "border border-border bg-surface shadow-[inset_0_1px_0_rgb(255_255_255_/_0.8),0_22px_44px_-36px_rgb(25_21_16_/_0.38)]"
                )}
              >
                {q.featured && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full border border-bg/10"
                  />
                )}
                <div className="flex items-center justify-between">
                  <div className={cn("flex gap-1", q.featured ? "text-[#F2C14E]" : "text-high")}>
                    {Array.from({ length: 5 }).map((_, j) => (
                      <Star key={j} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  <span
                    className={cn(
                      "font-mono text-[9px] uppercase tracking-[0.16em]",
                      q.featured ? "text-bg/35" : "text-subtle/70"
                    )}
                  >
                    Note · 0{i + 1}
                  </span>
                </div>

                <blockquote
                  className={cn(
                    "mt-6 flex-1 font-display text-[23px] leading-[1.18] tracking-tight",
                    q.featured ? "text-bg" : "text-fg"
                  )}
                >
                  “{q.quote}”
                </blockquote>

                <figcaption
                  className={cn(
                    "mt-7 flex items-center gap-3 border-t pt-5",
                    q.featured ? "border-bg/12" : "border-border"
                  )}
                >
                  <div
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full font-mono text-[11px] font-semibold",
                      q.featured
                        ? "bg-brand text-white"
                        : i === 1
                          ? "bg-brand-2 text-bg"
                          : "bg-[#F2C14E] text-ink"
                    )}
                  >
                    {q.initials}
                  </div>
                  <div>
                    <div
                      className={cn(
                        "text-sm font-semibold tracking-[-0.01em]",
                        q.featured ? "text-bg" : "text-fg"
                      )}
                    >
                      {q.name}
                    </div>
                    <div
                      className={cn(
                        "font-mono text-[10px] uppercase tracking-[0.08em]",
                        q.featured ? "text-bg/45" : "text-subtle"
                      )}
                    >
                      {q.role}
                    </div>
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
