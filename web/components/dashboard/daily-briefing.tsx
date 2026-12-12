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
import { Badge } from "@/components/ui/badge";
import { TaskEditDialog } from "@/components/tasks/task-edit-dialog";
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

  async function handleAutoPlan() {
    await autoPlanDay();
    setPlanned(true);
    setTimeout(() => setPlanned(false), 2600);
  }

  return (
    <section className="mb-4 space-y-3">
      <div className="glass-strong card-sheen rounded-2xl p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-2.5 py-0.5 text-[11px] font-medium text-brand-2">
                <Sparkles className="h-3 w-3" /> Executive Morning Briefing
              </span>
              <span className="font-mono text-[11px] tabular-nums text-subtle">
                {now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
              </span>
            </div>

            <h2 className="mt-2.5 font-display text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              {greeting}, {user.name.split(" ")[0]}
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              <RichText text={briefing} />
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="md"
              onClick={handleAutoPlan}
              disabled={isPlanning}
              className="min-w-[164px]"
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
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={loadDemoWorkspace}
              title="Restore default demo workspace"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset Demo</span>
            </Button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-border pt-4 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-bg/70 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                <Timer className="h-3.5 w-3.5 text-brand" /> Focus Capacity
              </span>
              <span className="font-mono font-semibold tabular-nums text-fg">
                {scheduledHours}h / {availableHours}h
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${capacityPct}%` }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-brand to-brand-2"
              />
            </div>
            <p className="mt-2 font-mono text-[11px] tabular-nums text-subtle">
              {capacityPct}% of open capacity allocated · {open.length} open tasks
            </p>
          </div>

          <div className="rounded-xl border border-border bg-bg/70 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                <ArrowUpRight className="h-3.5 w-3.5 text-brand-2" /> Top 3 High-Leverage Actions
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-subtle">Ranked</span>
            </div>
            <div className="mt-2 space-y-1.5">
              {topActions.length === 0 ? (
                <p className="text-xs text-subtle">All high-leverage tasks cleared.</p>
              ) : (
                topActions.map((task, idx) => (
                  <div
                    key={task.id}
                    className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs transition hover:bg-surface"
                  >
                    <button
                      onClick={() => completeTask(task.id)}
                      className="grid h-4 w-4 shrink-0 place-items-center rounded border border-border-strong text-transparent hover:border-low hover:text-low"
                      aria-label={`Complete ${task.title}`}
                    >
                      <Check className="h-2.5 w-2.5" />
                    </button>
                    <button
                      onClick={() => setEditingTask(task)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="font-mono text-[10px] tabular-nums text-subtle">0{idx + 1}</span>
                      <span className="truncate font-medium text-fg">{task.title}</span>
                    </button>
                    <span className="font-mono text-[10px] tabular-nums text-brand-2">
                      {task.priorityResult.score}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-bg/70 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                <ShieldAlert className={cn("h-3.5 w-3.5", criticalTasks.length > 0 ? "text-critical" : "text-low")} />
                Deadline Risk Alerts
              </span>
              <Badge tone={criticalTasks.length > 0 ? "critical" : atRiskTasks.length > 0 ? "high" : "success"}>
                <span className="font-mono tabular-nums">{atRiskTasks.length} flagged</span>
              </Badge>
            </div>
            <div className="mt-2 space-y-1.5">
              {atRiskTasks.length === 0 ? (
                <p className="text-xs text-low">Zero deadlines in danger zone.</p>
              ) : (
                atRiskTasks.slice(0, 2).map((task) => (
                  <button
                    key={task.id}
                    onClick={() => setEditingTask(task)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-surface"
                  >
                    <span className="truncate text-fg">{task.title}</span>
                    <span
                      className={cn(
                        "shrink-0 font-mono text-[11px] font-semibold tabular-nums",
                        task.riskResult.risk >= 75 ? "text-critical" : "text-high"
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

      {editingTask && (
        <TaskEditDialog open={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      )}
    </section>
  );
}
