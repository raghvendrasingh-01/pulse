"use client";

import * as React from "react";
import { motion } from "framer-motion";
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
import LightRays from "@/components/reactbits/LightRays";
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
  const availableHours = Math.max(1, availableMin / 60).toFixed(1);
  const capacityPct = Math.min(100, Math.round((focusMin / Math.max(60, availableMin)) * 100));

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = user.name.split(" ")[0];

  async function handleAutoPlan() {
    setPlanError(null);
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
      ? "border-brand-bright/40 bg-brand-bright/10 text-brand-bright"
      : atRiskTasks.length > 0
        ? "border-[#F2C14E]/40 bg-[#F2C14E]/10 text-[#F2C14E]"
        : "border-[#7BDCB5]/40 bg-[#7BDCB5]/10 text-[#7BDCB5]";

  return (
    <section className="mb-5 space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-ink bg-ink p-5 text-bg shadow-[6px_6px_0_0_var(--color-brand)] sm:p-6">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_100%_0%,rgba(255,122,77,0.2),transparent_55%)]"
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute inset-0 bg-grid-ink opacity-40" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 opacity-50" aria-hidden="true">
          <LightRays
            raysOrigin="top-right"
            raysColor="#FF7A4D"
            raysSpeed={0.45}
            lightSpread={0.6}
            rayLength={1.15}
            rayDensity={0.9}
            tilt={-8}
            glow={0.8}
            haze={0.3}
            intensity={0.85}
            pulsating={false}
            noiseAmount={0}
            className="opacity-70"
          />
        </div>

        <div className="relative z-10">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-brand-bright/35 bg-brand-bright/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-bright">
                  <Sparkles className="h-3 w-3" /> Executive Morning Briefing
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-bg/45">
                  {now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                </span>
              </div>

              <h2 className="mt-4 font-display text-4xl leading-[0.95] tracking-tight text-bg sm:text-5xl">
                {greeting}, <span className="italic text-brand-bright">{firstName}.</span>
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-bg/70">
                <RichText text={briefing} />
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <StarBorder
                theme="light"
                onClick={() => void handleAutoPlan()}
                disabled={isPlanning}
                backgroundColor="#F2EDE2"
                textColor="#14110E"
                borderColor="rgba(20,17,14,0.22)"
                color="#C43A14"
                trailColor="#0F6B5E"
                duration={4.5}
                thickness={1.25}
                radius={12}
                glow={0.75}
                className="min-w-[178px] justify-center text-sm font-semibold"
              >
                {isPlanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Planning day…
                  </>
                ) : planned ? (
                  <>
                    <Check className="h-4 w-4" /> Day Planned
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" /> Auto-Plan My Day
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
                className="h-11"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset Demo</span>
              </Button>
            </div>
          </div>

          {planError && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-brand-bright/35 bg-brand-bright/10 px-3 py-2 text-xs text-[#FFD2C0]"
            >
              {planError}
            </p>
          )}

          <div className="mt-6 grid gap-3 border-t border-bg/12 pt-5 lg:grid-cols-3">
            <div className="rounded-xl border border-bg/12 bg-bg/[0.055] p-3.5 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-bg/65">
                  <Timer className="h-3.5 w-3.5 text-brand-bright" /> Focus Capacity
                </span>
                <span className="font-mono font-semibold tabular-nums text-bg">
                  {scheduledHours}h / {availableHours}h
                </span>
              </div>
              <div
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-bg/12"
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
                  className="h-full rounded-full bg-gradient-to-r from-brand-bright to-[#F2C14E]"
                />
              </div>
              <p className="mt-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-bg/50">
                {capacityPct}% allocated · {open.length} open tasks
              </p>
            </div>

            <div className="rounded-xl border border-bg/12 bg-bg/[0.055] p-3.5 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-bg/65">
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#F2C14E]" /> Top 3 High-Leverage Actions
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-bg/40">Ranked</span>
              </div>
              <div className="mt-2.5 space-y-1">
                {topActions.length === 0 ? (
                  <p className="py-1 text-xs text-bg/55">All high-leverage tasks cleared.</p>
                ) : (
                  topActions.map((task, idx) => (
                    <div
                      key={task.id}
                      className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs transition hover:bg-bg/[0.07]"
                    >
                      <button
                        type="button"
                        onClick={() => completeTask(task.id)}
                        className="grid h-4 w-4 shrink-0 place-items-center rounded border border-bg/25 text-transparent transition hover:border-[#7BDCB5] hover:text-[#7BDCB5]"
                        aria-label={`Complete ${task.title}`}
                      >
                        <Check className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTask(task)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="font-mono text-[10px] tabular-nums text-bg/40">0{idx + 1}</span>
                        <span className="truncate font-medium text-bg">{task.title}</span>
                      </button>
                      <span className="font-mono text-[10px] tabular-nums text-brand-bright">
                        {task.priorityResult.score}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-bg/12 bg-bg/[0.055] p-3.5 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-bg/65">
                  <ShieldAlert
                    className={cn(
                      "h-3.5 w-3.5",
                      criticalTasks.length > 0 ? "text-brand-bright" : "text-[#7BDCB5]"
                    )}
                  />
                  Deadline Risk Alerts
                </span>
                <span
                  className={cn(
                    "rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase leading-4 tracking-[0.08em]",
                    flagTone
                  )}
                >
                  {atRiskTasks.length} flagged
                </span>
              </div>
              <div className="mt-2.5 space-y-1">
                {atRiskTasks.length === 0 ? (
                  <p className="py-1 text-xs text-[#7BDCB5]">Zero deadlines in danger zone.</p>
                ) : (
                  atRiskTasks.slice(0, 2).map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setEditingTask(task)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-bg/[0.07]"
                    >
                      <span className="truncate text-bg">{task.title}</span>
                      <span
                        className={cn(
                          "shrink-0 font-mono text-[10px] font-semibold tabular-nums",
                          task.riskResult.risk >= 75 ? "text-brand-bright" : "text-[#F2C14E]"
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
