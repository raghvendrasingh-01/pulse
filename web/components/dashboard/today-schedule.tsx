"use client";

import * as React from "react";
import { CalendarClock, RefreshCw, Coffee, Zap, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { useStore } from "@/components/providers/demo-store";
import { Widget } from "./widget";
import { formatTime, cn } from "@/lib/utils";
import { TaskEditDialog } from "@/components/tasks/task-edit-dialog";
import type { TaskWithIntel } from "@/lib/types";

export function TodaySchedule() {
  const { schedule, tasksDerived, autoPlanDay, isPlanning, lastPlannedAt, now } = useStore();
  const [editingTask, setEditingTask] = React.useState<TaskWithIntel | null>(null);
  const [planError, setPlanError] = React.useState<string | null>(null);

  async function handleRegenerate() {
    setPlanError(null);
    try {
      await autoPlanDay();
    } catch {
      setPlanError("Couldn't regenerate today's schedule. Try again.");
    }
  }

  const blocks = schedule.filter((b) => new Date(b.end).getTime() > now.getTime() - 30 * 60000);

  return (
    <Widget
      title="Today's schedule"
      icon={CalendarClock}
      action={
        <button
          type="button"
          onClick={() => void handleRegenerate()}
          disabled={isPlanning}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-muted transition hover:border-border-strong hover:text-fg disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3 w-3", isPlanning && "animate-spin")} /> Regenerate
        </button>
      }
      href="/planner"
    >
      {planError && (
        <p role="alert" className="mb-3 rounded-lg border border-critical/30 bg-critical/8 px-3 py-2 text-xs text-critical">
          {planError}
        </p>
      )}
      {blocks.length === 0 ? (
        <p className="py-8 text-center text-sm text-subtle">Nothing left scheduled today.</p>
      ) : (
        <div key={lastPlannedAt} className="relative space-y-1.5">
          {blocks.map((b, i) => {
            const isBreak = b.kind === "break";
            const isEvent = b.kind === "event";
            const Icon = isBreak ? Coffee : isEvent ? CalendarClock : b.rescue ? Zap : Sparkles;
            const live =
              new Date(b.start).getTime() <= now.getTime() && new Date(b.end).getTime() > now.getTime();
            return (
              <motion.div
                key={b.id}
                role={b.taskId ? "button" : undefined}
                tabIndex={b.taskId ? 0 : undefined}
                aria-label={b.taskId ? `Edit task ${b.title}` : undefined}
                onClick={() => {
                  if (b.taskId) {
                    const task = tasksDerived.find((t) => t.id === b.taskId);
                    if (task) setEditingTask(task);
                  }
                }}
                onKeyDown={(e) => {
                  if (!b.taskId || (e.key !== "Enter" && e.key !== " ")) return;
                  e.preventDefault();
                  const task = tasksDerived.find((t) => t.id === b.taskId);
                  if (task) setEditingTask(task);
                }}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(i * 0.04, 0.35), ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                  b.taskId && "cursor-pointer hover:bg-surface-2/60",
                  live ? "border-brand/50 bg-brand/10" : "border-border bg-bg/60",
                  b.rescue && "border-critical/40 bg-critical/8"
                )}
              >
                <span className="w-28 shrink-0 font-mono text-[11px] tabular-nums text-subtle">
                  {formatTime(b.start)}–{formatTime(b.end)}
                </span>
                <span
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                    isBreak
                      ? "bg-low/15 text-low"
                      : isEvent
                        ? "bg-medium/15 text-medium"
                        : b.rescue
                          ? "bg-critical/15 text-critical"
                          : "bg-brand/15 text-brand"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="flex-1 truncate text-sm text-fg">{b.title}</span>
                {live && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-medium text-brand-2">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-2" /> Now
                  </span>
                )}
                {b.rescue && !live && (
                  <span className="rounded-md bg-critical/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-critical">
                    RESCUE
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
      {editingTask && (
        <TaskEditDialog open={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      )}
    </Widget>
  );
}
