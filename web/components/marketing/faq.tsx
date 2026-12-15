"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { Reveal } from "./reveal";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    q: "How is this different from a to-do list or reminders app?",
    a: "To-do lists are passive — they wait for you. Pulse is active: it plans your day around your calendar, scores each deadline's miss-risk, reschedules when things slip, and nudges you before it's too late. It does the thinking, not just the storing.",
  },
  {
    q: "How does the deadline prediction actually work?",
    a: "Pulse estimates the work left on a task and compares it to the free time genuinely available on your calendar before the deadline. If the work won't fit, the risk climbs — and it proposes a concrete fix like clearing an evening or breaking the task down.",
  },
  {
    q: "Do I need to connect my calendar?",
    a: "No, but it's better with it. Connect Google Calendar and Pulse schedules around your real meetings and classes. Without it, you still get prioritization, risk scoring, and AI planning.",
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
    <section id="faq" className="px-4 py-24 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-10 border-t-2 border-fg pt-5 lg:grid-cols-[0.82fr_1.18fr] lg:gap-16">
        <Reveal>
          <div className="lg:sticky lg:top-28">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
              04 / Questions, answered
            </p>
            <h2 className="mt-3 max-w-md font-display text-4xl leading-[0.95] tracking-tight text-fg sm:text-6xl">
              Everything you might <em className="text-brand">wonder.</em>
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
              Still curious? The live demo opens a full workspace with sample tasks, a
              calendar, and a plan — no signup, no setup, no pressure.
            </p>
            <div className="mt-8 hidden items-center gap-3 rounded-xl border border-border bg-surface/70 p-4 lg:flex">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/10 font-mono text-[11px] font-semibold text-brand">
                P.
              </span>
              <p className="text-xs leading-relaxed text-muted">
                <span className="font-medium text-fg">Pulse Editorial</span> — answers written
                by the people building the planner.
              </p>
            </div>
          </div>
        </Reveal>

        <Reveal i={1}>
          <div className="border-t border-fg/15">
            {FAQS.map((item, i) => {
              const isOpen = open === i;
              return (
                <div key={item.q} className="border-b border-fg/15">
                  <button
                    type="button"
                    id={`faq-question-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-answer-${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="group flex w-full items-start justify-between gap-5 py-5 text-left"
                  >
                    <span className="flex min-w-0 items-start gap-4">
                      <span className="w-6 shrink-0 pt-2 font-mono text-[10px] tracking-[0.1em] text-subtle">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={cn(
                          "font-display text-[23px] leading-[1.16] tracking-tight transition-colors sm:text-[27px]",
                          isOpen ? "text-fg" : "text-fg/80 group-hover:text-brand"
                        )}
                      >
                        {item.q}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-all duration-300",
                        isOpen
                          ? "rotate-45 border-brand bg-brand text-white"
                          : "border-border bg-surface text-muted group-hover:border-fg group-hover:text-fg"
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
                        <p className="max-w-2xl pb-6 pl-10 pr-10 text-sm leading-relaxed text-muted">
                          {item.a}
                        </p>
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
