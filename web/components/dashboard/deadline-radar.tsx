"use client";

import * as React from "react";
import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ShieldAlert,
  Wand2,
  Check,
  Scissors,
  ArrowRight,
  Clock,
  Loader2,
  ListTree,
} from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { RadialGauge } from "@/components/ui/radial-gauge";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatDuration, relativeTime, cn } from "@/lib/utils";
import { TaskEditDialog } from "@/components/tasks/task-edit-dialog";
import type { TaskWithIntel } from "@/lib/types";

function riskStatusBadge(risk: number): { label: "CRITICAL" | "AT RISK" | "ON TRACK"; cls: string } {
  if (risk >= 75) {
    return {
      label: "CRITICAL",
      cls: "border-critical/40 bg-critical/12 text-critical",
    };
  }
  if (risk >= 45) {
    return {
      label: "AT RISK",
      cls: "border-high/40 bg-high/12 text-high",
    };
  }
  return {
    label: "ON TRACK",
    cls: "border-low/40 bg-low/12 text-low",
  };
}

export function DeadlineRadar() {
  const {
    tasksDerived,
    autoPlanDay,
    breakDownTask,
    toggleSubtask,
    breakingDownId,
    isPlanning,
    now,
  } = useStore();
  const [rescued, setRescued] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithIntel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rescueTimerRef = React.useRef<number | null>(null);

  React.useEffect(
    () => () => {
      if (rescueTimerRef.current !== null) window.clearTimeout(rescueTimerRef.current);
    },
    []
  );

  async function handleRescue() {
    setError(null);
    try {
      await autoPlanDay();
      setRescued(true);
      if (rescueTimerRef.current !== null) window.clearTimeout(rescueTimerRef.current);
      rescueTimerRef.current = window.setTimeout(() => setRescued(false), 2600);
    } catch {
      setError("Couldn't rebuild your day right now. Try again.");
    }
  }

  async function handleBreakDown(taskId: string) {
    setError(null);
    try {
      await breakDownTask(taskId);
    } catch {
      setError("Couldn't break that task down. Try again.");
    }
  }

  const rankedRisks = tasksDerived
    .filter((t) => t.status !== "done")
    .sort((a, b) => b.riskResult.risk - a.riskResult.risk);

  const top = rankedRisks[0];
  if (!top) return null;

  const secondary = rankedRisks.slice(1, 3);
  const { riskResult: r } = top;
  const status = riskStatusBadge(r.risk);
  const effortHours = Math.round((r.workRemainingMin / 60) * 10) / 10;
  const freeHours = Math.round((r.freeTimeBeforeDeadlineMin / 60) * 10) / 10;
  const maxBar = Math.max(effortHours, freeHours, 1);
  const effortPct = Math.min(100, Math.round((effortHours / maxBar) * 100));
  const freePct = Math.min(100, Math.round((freeHours / maxBar) * 100));
  const isBreaking = breakingDownId === top.id;

  return (
    <div className="card-sheen glass relative overflow-hidden rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium">
          <ShieldAlert className={r.risk >= 75 ? "h-4 w-4 text-critical" : r.risk >= 45 ? "h-4 w-4 text-high" : "h-4 w-4 text-low"} />
          <span className="font-display text-sm font-semibold text-fg">Deadline Risk Radar</span>
        </div>
        <span
          className={cn(
            "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider",
            status.cls
          )}
        >
          {status.label}
        </span>
      </div>

      <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <RadialGauge value={r.risk} size={140} stroke={10} sublabel="miss risk" className="shrink-0" />

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <button
              type="button"
              onClick={() => setEditingTask(top)}
              className="truncate font-display text-xl font-semibold text-fg hover:text-brand-2"
            >
              {top.title}
            </button>
          </div>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-subtle">
            due {relativeTime(top.deadline, now)} · {effortHours}h required · {freeHours}h free window
          </p>

          <div className="mt-3 space-y-2 rounded-xl border border-border bg-bg/70 p-3 text-left">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted">Available Slack (Hours Left)</span>
              <span className="font-mono font-semibold tabular-nums text-brand-2">{freeHours}h</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-brand-2 transition-all duration-500" style={{ width: `${freePct}%` }} />
            </div>

            <div className="flex items-center justify-between pt-1 text-[11px]">
              <span className="text-muted">Estimated Effort Required</span>
              <span className={cn("font-mono font-semibold tabular-nums", effortHours > freeHours ? "text-critical" : "text-low")}>
                {effortHours}h
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className={cn("h-full rounded-full transition-all duration-500", effortHours > freeHours ? "bg-critical" : "bg-low")}
                style={{ width: `${effortPct}%` }}
              />
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-muted">{r.message}</p>

          {top.subtasks.length > 0 && (
            <div className="mt-3 rounded-xl border border-border bg-bg/50 p-3 text-left">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-muted">
                <span className="inline-flex items-center gap-1">
                  <ListTree className="h-3.5 w-3.5 text-brand" /> Actionable Subtasks
                </span>
                <span className="font-mono tabular-nums text-subtle">
                  {top.subtasks.filter((s) => s.done).length}/{top.subtasks.length} done
                </span>
              </div>
              <div className="space-y-1">
                {top.subtasks.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => toggleSubtask(top.id, sub.id)}
                    aria-pressed={sub.done}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition hover:bg-surface"
                  >
                    <span
                      className={cn(
                        "grid h-4 w-4 shrink-0 place-items-center rounded border",
                        sub.done ? "border-brand bg-brand text-white" : "border-border-strong text-transparent"
                      )}
                    >
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    <span className={cn("flex-1 truncate", sub.done ? "text-subtle line-through" : "text-fg")}>
                      {sub.title}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-subtle">
                      <Clock className="h-2.5 w-2.5" />
                      {formatDuration(sub.estimateMin)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-critical/30 bg-critical/8 px-3 py-2 text-xs text-critical">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
            <Button
              size="sm"
              variant={r.risk < 45 ? "secondary" : "primary"}
              disabled={isPlanning}
              onClick={() => void handleRescue()}
            >
              <AnimatePresence mode="wait" initial={false}>
                {rescued ? (
                  <motion.span key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1.5">
                    <Check className="h-4 w-4" /> Day rebuilt
                  </motion.span>
                ) : (
                  <motion.span key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1.5">
                    <Wand2 className="h-4 w-4" /> Rescue my day
                  </motion.span>
                )}
              </AnimatePresence>
            </Button>

            <Button
              size="sm"
              variant="secondary"
              disabled={isBreaking}
              onClick={() => void handleBreakDown(top.id)}
            >
              {isBreaking ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Breaking down…
                </>
              ) : (
                <>
                  <Scissors className="h-3.5 w-3.5 text-brand-2" /> AI Break Down
                </>
              )}
            </Button>

            <Link href="/planner" className={buttonVariants({ size: "sm", variant: "ghost" })}>
              Plan around it <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {secondary.length > 0 && (
        <div className="mt-5 grid gap-2.5 border-t border-border pt-4 sm:grid-cols-2">
          {secondary.map((item) => {
            const st = riskStatusBadge(item.riskResult.risk);
            const reqH = Math.round((item.riskResult.workRemainingMin / 60) * 10) / 10;
            const availH = Math.round((item.riskResult.freeTimeBeforeDeadlineMin / 60) * 10) / 10;
            const breaking = breakingDownId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-bg/70 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTask(item)}
                    className="truncate text-left text-xs font-semibold text-fg hover:text-brand-2"
                  >
                    {item.title}
                  </button>
                  <span className={cn("shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold", st.cls)}>
                    {st.label} · {item.riskResult.risk}%
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between font-mono text-[10px] tabular-nums text-subtle">
                  <span>{availH}h left vs {reqH}h work</span>
                  <button
                    type="button"
                    disabled={breaking}
                    onClick={() => void handleBreakDown(item.id)}
                    className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-brand-2 hover:underline disabled:opacity-50"
                  >
                    {breaking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Scissors className="h-3 w-3" />}
                    AI Break Down
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editingTask && (
        <TaskEditDialog open={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      )}
    </div>
  );
}
