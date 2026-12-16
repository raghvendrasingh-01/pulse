"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { Reveal } from "./reveal";
import { cn } from "@/lib/utils";
import { LiveClock } from "@/components/ui/live-clock";

const FAQS = [
  {
    q: "How is this different from a to-do list or reminders app?",
    a: "To-do lists are passive — they wait for you. Pulse is active: it plans your day around your calendar, scores each deadline’s miss-risk, reschedules when things slip, and nudges you before it’s too late. It does the thinking, not just the storing.",
  },
  {
    q: "How does deadline prediction actually work?",
    a: "Pulse estimates the work left on a task and compares it to the free time genuinely available on your calendar before the deadline. If the work won’t fit, the risk climbs — and it proposes a concrete fix like clearing an evening or breaking the task down.",
  },
  {
    q: "Do I need to connect my calendar?",
    a: "No, but it’s better with it. Connect Google Calendar and Pulse schedules around your real meetings and classes. Without it, you still get prioritization, risk scoring, and AI planning.",
  },
  {
    q: "Is my data private?",
    a: "Yes. Your tasks and calendar stay yours. Pulse runs its planning intelligence on your data only to build your plan — never to train shared models.",
  },
  {
    q: "Is it really free for students?",
    a: "The core planner, deadline radar, and habit tracking are free forever for students. Pro adds unlimited AI planning, calendar auto-sync, and the burnout radar.",
  },
];

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="relative scroll-mt-24 overflow-hidden bg-paper px-5 py-24 text-ink sm:px-8 sm:py-28">
      <div className="pointer-events-none absolute inset-0 paper-lines opacity-50" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[1500px] gap-12 border-t-2 border-ink pt-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <Reveal>
          <div className="lg:sticky lg:top-28">
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-brand-ink">
              05 / Operating manual
            </p>
            <h2 className="mt-4 max-w-md font-display text-[clamp(2.8rem,5.3vw,5rem)] leading-[0.88] tracking-[-0.04em]">
              Questions,
              <br />
              <em className="text-brand-ink">answered.</em>
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-ink/55">
              Still curious? The live demo opens a full workspace with sample tasks, a
              calendar, and a plan — no signup, no setup, no pressure.
            </p>

            <div className="mt-8 max-w-xs border border-ink/15 bg-ink p-4 text-paper">
              <div className="flex items-center justify-between gap-3 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/40">
                <span>Pulse field manual</span>
                <span>Rev. 04</span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-3 border-t border-paper/10 pt-3">
                <div>
                  <p className="font-display text-[20px] leading-tight tracking-tight">
                    The engine is
                    <br />
                    <em className="text-brand-bright">always running.</em>
                  </p>
                  <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-paper/35">
                    Local · deterministic · private
                  </p>
                </div>
                <LiveClock showSeconds className="text-[10px] text-brand-2" />
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal i={1}>
          <div className="border-t border-ink/20">
            {FAQS.map((item, i) => {
              const isOpen = open === i;
              return (
                <div key={item.q} className="border-b border-ink/15">
                  <button
                    type="button"
                    id={`faq-question-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? `faq-answer-${i}` : undefined}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="group flex w-full items-start justify-between gap-5 py-5 text-left"
                  >
                    <span className="flex min-w-0 items-start gap-4">
                      <span className="w-7 shrink-0 pt-1.5 font-mono text-[9px] tracking-[0.12em] text-ink/55">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={cn(
                          "font-display text-[22px] leading-[1.16] tracking-tight transition-colors sm:text-[26px]",
                          isOpen ? "text-ink" : "text-ink/75 group-hover:text-brand-ink"
                        )}
                      >
                        {item.q}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 grid h-8 w-8 shrink-0 place-items-center border transition-all duration-300",
                        isOpen
                          ? "rotate-45 border-brand bg-brand text-ink"
                          : "border-ink/20 text-ink/50 group-hover:border-ink group-hover:text-ink"
                      )}
                    >
                      <Plus className="h-4 w-4" />
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-answer-${i}`}
                        role="region"
                        aria-labelledby={`faq-question-${i}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div className="max-w-xl pb-6 pl-11 pr-6">
                          <p className="border-l border-brand/50 pl-4 text-sm leading-relaxed text-ink/65">
                            {item.a}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
