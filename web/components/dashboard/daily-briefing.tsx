"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  ShieldAlert,
  Timer,
  Check,
  Wand2,
  RotateCcw,
  Loader2,
  ArrowUpRight,
} from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { useAuthSession } from "@/components/providers/auth-provider";
import { generateBriefing, freeMinutesBefore } from "@/lib/intelligence";
import { RichText } from "@/components/ui/rich-text";
import { Button } from "@/components/ui/button";
import { TaskEditDialog } from "@/components/tasks/task-edit-dialog";
import StarBorder from "@/components/reactbits/StarBorder";
import { SplitFlapClock } from "@/components/ui/split-flap-clock";
import { cn, relativeTime } from "@/lib/utils";
import type { TaskWithIntel } from "@/lib/types";

export function DailyBriefing() {
  const {
    tasksDerived,
    events,
    schedule,
    settings,
    now,
    autoPlanDay,
    isPlanning,
    completeTask,
    loadDemoWorkspace,
  } = useStore();
  const { user } = useAuthSession();
  const router = useRouter();
  const [planned, setPlanned] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<TaskWithIntel | null>(null);
  const [planError, setPlanError] = React.useState<string | null>(null);
  const plannedTimerRef = React.useRef<number | null>(null);

  React.useEffect(
    () => () => {
      if (plannedTimerRef.current !== null) window.clearTimeout(plannedTimerRef.current);
    },
    []
  );

  const briefing = generateBriefing(tasksDerived, events, now);
  const open = tasksDerived.filter((t) => t.status !== "done");
  const topActions = open.slice(0, 3);
  const criticalTasks = open.filter((t) => t.riskResult.risk >= 75);
  const atRiskTasks = open.filter((t) => t.riskResult.risk >= 45);

  const focusMin = schedule
    .filter((b) => b.kind === "focus")
    .reduce((s, b) => s + (new Date(b.end).getTime() - new Date(b.start).getTime()) / 60000, 0);

  const endOfDay = new Date(now);
  endOfDay.setHours(settings.dayEndHour, 0, 0, 0);
  const availableMin = Math.max(
    focusMin,
    freeMinutesBefore(endOfDay.toISOString(), {
      now,
      events,
      dayStartHour: settings.dayStartHour,
      dayEndHour: settings.dayEndHour,
    })
  );

  const scheduledHours = (focusMin / 60).toFixed(1);
  const availableHours = (availableMin / 60).toFixed(1);
  const dayClosed =
    now.getHours() >= settings.dayEndHour || now.getHours() < settings.dayStartHour;
  const capacityPct = Math.min(100, Math.round((focusMin / Math.max(60, availableMin)) * 100));

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = user.name.split(" ")[0];

  async function handleAutoPlan() {
    setPlanError(null);
    if (dayClosed) {
      router.push("/planner");
      return;
    }
    try {
      await autoPlanDay();
      setPlanned(true);
      if (plannedTimerRef.current !== null) window.clearTimeout(plannedTimerRef.current);
      plannedTimerRef.current = window.setTimeout(() => setPlanned(false), 2600);
    } catch {
      setPlanError("Couldn't auto-plan your day right now. Try again.");
    }
  }

  const flagTone =
    criticalTasks.length > 0
      ? "border-brand/40 bg-brand/10 text-brand-bright"
      : atRiskTasks.length > 0
        ? "border-high/40 bg-high/10 text-high"
        : "border-brand-2/40 bg-brand-2/10 text-brand-2";

  return (
    <section className="mb-5 space-y-3">
      <div className="relative overflow-hidden border border-paper/12 bg-ink p-5 text-paper shadow-[6px_6px_0_0_rgba(255,90,31,0.18)] sm:p-7">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_100%_0%,rgba(255,90,31,0.16),transparent_55%)]"
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-35" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-paper/[0.07] bg-guilloche opacity-40"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 border border-brand/40 bg-brand/[0.10] px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-brand-bright">
                  <Sparkles className="h-3 w-3" /> Daily briefing
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-paper/35">
                  {now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                </span>
                <span className="hidden h-px w-10 bg-paper/15 sm:block" />
                <span className="hidden items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-paper/30 sm:inline-flex">
                  <span className="h-1 w-1 rounded-full bg-brand-2" /> Briefing compiled locally
                </span>
              </div>

              <h2 className="mt-4 font-display text-[clamp(2.4rem,4vw,3.6rem)] leading-[0.9] tracking-[-0.03em] text-paper">
                {greeting},{" "}
                <span className="italic text-brand-bright">{firstName}.</span>
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-paper/60">
                <RichText text={briefing} />
              </p>
            </div>

            <div className="flex shrink-0 flex-col gap-3 xl:items-end">
              <div className="hidden border border-paper/12 bg-paper/[0.03] px-3 py-2.5 xl:block">
                <p className="font-mono text-[7px] uppercase tracking-[0.18em] text-paper/30">
                  Local time / 24h
                </p>
                <SplitFlapClock className="mt-1.5" fontSize={22} seconds={false} />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <StarBorder
                  theme="dark"
                  onClick={() => void handleAutoPlan()}
                  disabled={isPlanning}
                  backgroundColor="#FF5A1F"
                  textColor="#050607"
                  borderColor="rgba(5,6,7,0.25)"
                  color="#F3EEE3"
                  trailColor="#C6F26B"
                  duration={4.5}
                  thickness={1.25}
                  radius={6}
                  glow={0.8}
                  className="min-w-[178px] justify-center text-sm font-semibold"
                >
                  {isPlanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Planning day…
                    </>
                  ) : planned ? (
                    <>
                      <Check className="h-4 w-4" /> Day planned
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-4 w-4" /> {dayClosed ? "Open tomorrow's plan" : "Auto-plan my day"}
                    </>
                  )}
                </StarBorder>
                <Button
                  variant="inverse"
                  size="md"
                  onClick={() => {
                    setPlanError(null);
                    setPlanned(false);
                    loadDemoWorkspace();
                  }}
                  title="Restore default demo workspace"
                  aria-label="Reset demo workspace"
                  className="h-11 border-paper/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset demo</span>
                </Button>
              </div>
            </div>
          </div>

          {planError && (
            <p
              role="alert"
              className="mt-3 border border-brand/35 bg-brand/10 px-3 py-2 text-xs text-brand-bright"
            >
              {planError}
            </p>
          )}

          <div className="mt-6 grid gap-3 border-t border-paper/10 pt-5 xl:grid-cols-3">
            <div className="min-w-0 overflow-hidden border border-paper/10 bg-paper/[0.03] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-paper/55">
                  <Timer className="h-3.5 w-3.5 text-brand-bright" /> Focus capacity
                </span>
                <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-paper">
                  {scheduledHours}h / {availableHours}h
                </span>
              </div>
              <div
                className="mt-3 flex h-2 w-full gap-px overflow-hidden bg-paper/10"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={capacityPct}
                aria-label="Focus capacity allocated"
              >
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${capacityPct}%` }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full bg-gradient-to-r from-brand to-brand-3"
                />
              </div>
              <p className="mt-2.5 font-mono text-[9px] uppercase tracking-[0.1em] text-paper/35">
                {capacityPct}% allocated · {open.length} open tasks
              </p>
            </div>

            <div className="min-w-0 overflow-hidden border border-paper/10 bg-paper/[0.03] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-paper/55">
                  <ArrowUpRight className="h-3.5 w-3.5 text-brand-3" /> Top 3 actions
                </span>
                <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-paper/30">Ranked</span>
              </div>
              <div className="mt-2.5 space-y-1">
                {topActions.length === 0 ? (
                  <p className="py-1 text-xs text-paper/45">All high-leverage tasks cleared.</p>
                ) : (
                  topActions.map((task, idx) => (
                    <div
                      key={task.id}
                      className="flex min-h-7 min-w-0 items-center gap-2 px-1.5 py-1.5 text-xs transition hover:bg-paper/[0.05]"
                    >
                      <button
                        type="button"
                        onClick={() => completeTask(task.id)}
                        className="grid h-6 w-6 shrink-0 place-items-center border border-paper/25 text-transparent transition hover:border-brand-2 hover:text-brand-2"
                        aria-label={`Complete ${task.title}`}
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTask(task)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="font-mono text-[9px] tabular-nums text-paper/30">0{idx + 1}</span>
                        <span className="line-clamp-2 min-w-0 flex-1 font-medium leading-snug text-paper/85">{task.title}</span>
                      </button>
                      <span className="font-mono text-[10px] tabular-nums text-brand-bright">
                        {task.priorityResult.score}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="min-w-0 overflow-hidden border border-paper/10 bg-paper/[0.03] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-paper/55">
                  <ShieldAlert
                    className={cn(
                      "h-3.5 w-3.5",
                      criticalTasks.length > 0 ? "text-brand-bright" : "text-brand-2"
                    )}
                  />
                  Deadline alerts
                </span>
                <span
                  className={cn(
                    "shrink-0 border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase leading-4 tracking-[0.08em]",
                    flagTone
                  )}
                >
                  {atRiskTasks.length} flagged
                </span>
              </div>
              <div className="mt-2.5 space-y-1">
                {atRiskTasks.length === 0 ? (
                  <p className="py-1 text-xs text-brand-2">Zero deadlines in the danger zone.</p>
                ) : (
                  atRiskTasks.slice(0, 2).map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setEditingTask(task)}
                      className="flex min-h-7 w-full min-w-0 items-center justify-between gap-2 px-1.5 py-1.5 text-left text-xs transition hover:bg-paper/[0.05]"
                    >
                      <span className="line-clamp-2 min-w-0 text-paper/85">{task.title}</span>
                      <span
                        className={cn(
                          "shrink-0 font-mono text-[10px] font-semibold tabular-nums",
                          task.riskResult.risk >= 75 ? "text-brand-bright" : "text-high"
                        )}
                      >
                        {task.riskResult.risk}% · {relativeTime(task.deadline, now)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {editingTask && (
        <TaskEditDialog open={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      )}
    </section>
  );
}
