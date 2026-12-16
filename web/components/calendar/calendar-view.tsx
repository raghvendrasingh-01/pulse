"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { generateRange } from "@/lib/intelligence";
import { formatTime, cn } from "@/lib/utils";
import type { ScheduleBlock, TaskWithIntel } from "@/lib/types";
import { TaskEditDialog } from "@/components/tasks/task-edit-dialog";

const DAY_START = 7;
const DAY_END = 23;
const HOUR_PX = 46;

const BLOCK_STYLE: Record<string, string> = {
  event: "bg-medium/20 border-medium/40 text-fg",
  focus: "bg-brand/20 border-brand/40 text-fg",
  task: "bg-brand/20 border-brand/40 text-fg",
  break: "bg-low/15 border-low/30 text-muted",
  buffer: "bg-surface-2 border-border text-subtle",
};

export function CalendarView() {
  const { tasks, tasksDerived, events, now, pinnedBlocks, settings } = useStore();
  const [weekOffset, setWeekOffset] = React.useState(0);
  const [editingTask, setEditingTask] = React.useState<TaskWithIntel | null>(null);

  const gridStart = Math.min(DAY_START, settings.dayStartHour);
  const gridEnd = Math.max(DAY_END, settings.dayEndHour);

  const start = React.useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() + weekOffset * 7);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [now, weekOffset]);

  // Generate enough days from today to cover the viewed week (past weeks fall
  // back to their calendar events below).
  const daysAhead = Math.max(0, weekOffset * 7);
  const { days: range } = React.useMemo(
    () =>
      generateRange({
        tasks,
        events,
        now,
        days: daysAhead + 7,
        pinnedBlocks,
        dayStartHour: settings.dayStartHour,
        dayEndHour: settings.dayEndHour,
        maxFocusMin: settings.maxFocusMin,
        breakMin: settings.breakMin,
      }),
    [
      tasks,
      events,
      now,
      daysAhead,
      pinnedBlocks,
      settings.dayStartHour,
      settings.dayEndHour,
      settings.maxFocusMin,
      settings.breakMin,
    ]
  );

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const entry = range.find((r) => r.date.toDateString() === date.toDateString());
    const blocks = entry?.blocks ?? events.filter((e) => new Date(e.start).toDateString() === date.toDateString()).map(toBlock);
    const deadlines = tasks.filter((t) => t.status !== "done" && new Date(t.deadline).toDateString() === date.toDateString());
    return { date, blocks, deadlines, isToday: date.toDateString() === now.toDateString() };
  });

  const hours = Array.from({ length: gridEnd - gridStart }, (_, i) => gridStart + i);
  const gridHeight = hours.length * HOUR_PX;
  const label = `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${new Date(start.getTime() + 6 * 864e5).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brand">Time map</p>
          <h2 className="mt-1.5 font-display text-[clamp(1.9rem,2.6vw,2.5rem)] leading-none tracking-[-0.03em] text-fg">
            The week, at a glance.
          </h2>
          <p className="mt-2 text-xs text-subtle">Your meetings, plus the focus blocks Pulse scheduled for you.</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="grid h-8 w-8 place-items-center rounded-lg text-subtle transition hover:text-fg"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-36 text-center text-sm font-semibold text-fg">{label}</span>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => setWeekOffset((w) => w + 1)}
              className="grid h-8 w-8 place-items-center rounded-lg text-subtle transition hover:text-fg"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {weekOffset !== 0 && (
            <button type="button" onClick={() => setWeekOffset(0)} className="text-xs text-brand hover:underline">
              This week
            </button>
          )}
        </div>
      </div>

      <div className="glass card-sheen overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <div style={{ minWidth: 880 }}>
        {/* Day headers */}
        <div className="grid grid-cols-[3rem_repeat(7,1fr)] border-b border-paper/10">
          <div />
          {week.map((d) => (
            <div key={d.date.toISOString()} className={cn("border-l border-paper/10 px-2 py-2 text-center", d.isToday && "bg-brand/[0.08]")}>
              <div className="font-mono text-[8px] uppercase tracking-[0.16em] text-subtle">
                {d.date.toLocaleDateString("en-US", { weekday: "short" })}
              </div>
              <div className={cn("mt-0.5 font-mono text-[13px] font-semibold tabular-nums", d.isToday ? "text-brand" : "text-fg")}>{d.date.getDate()}</div>
            </div>
          ))}
        </div>

        {/* Grid body */}
          <div className="grid grid-cols-[3rem_repeat(7,1fr)]">
            {/* hour gutter */}
            <div className="relative" style={{ height: gridHeight }}>
              {hours.map((h) => (
                <div key={h} className="absolute right-2 -translate-y-1/2 font-mono text-[10px] tabular-nums text-subtle" style={{ top: (h - gridStart) * HOUR_PX }}>
                  {h % 12 === 0 ? 12 : h % 12}{h < 12 ? "a" : "p"}
                </div>
              ))}
            </div>

            {/* day columns */}
            {week.map((d) => (
              <div key={d.date.toISOString()} className={cn("relative border-l border-paper/10", d.isToday && "bg-brand/[0.04]")} style={{ height: gridHeight }}>
                {hours.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-paper/[0.06]" style={{ top: (h - gridStart) * HOUR_PX }} />
                ))}

                {d.blocks.filter((b) => b.kind !== "buffer").map((b) => {
                  const top = Math.min(pos(b.start), Math.max(0, gridHeight - 18));
                  const height = Math.max(18, Math.min(gridHeight - top, pos(b.end) - top));
                  const content = (
                    <>
                      <div className="truncate text-[10px] font-medium leading-tight" title={b.title}>{b.title}</div>
                      {height > 30 && <div className="truncate font-mono text-[9px] tabular-nums text-subtle">{formatTime(b.start)}</div>}
                    </>
                  );
                  const blockClass = cn(
                    "absolute inset-x-1 overflow-hidden rounded border px-1.5 py-1 text-left",
                    BLOCK_STYLE[b.kind],
                    b.rescue && "border-critical/50 bg-critical/15"
                  );
                  if (b.taskId) {
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          const task = tasksDerived.find((t) => t.id === b.taskId);
                          if (task) setEditingTask(task);
                        }}
                        className={cn(blockClass, "cursor-pointer transition-opacity hover:opacity-80")}
                        style={{ top: top + 1, height: height - 2 }}
                      >
                        {content}
                      </button>
                    );
                  }
                  return (
                    <div key={b.id} className={blockClass} style={{ top: top + 1, height: height - 2 }}>
                      {content}
                    </div>
                  );
                })}

                {/* deadline markers */}
                {d.deadlines.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      const derived = tasksDerived.find((td) => td.id === t.id);
                      if (derived) setEditingTask(derived);
                    }}
                    className="absolute inset-x-0 z-10 flex w-full cursor-pointer items-center gap-1 text-left transition-opacity hover:opacity-80"
                    style={{ top: Math.min(gridHeight - 14, pos(t.deadline)) }}
                  >
                    <span className="h-px flex-1 bg-critical/60" />
                    <span className="min-h-6 max-w-[92px] truncate bg-critical/20 px-1 py-1 text-[8px] font-medium leading-none text-critical">⚑ {t.title.slice(0, 10)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-subtle">
        <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-subtle sm:hidden">
          Swipe the timetable →
        </span>
        <Legend color="bg-medium" label="Meeting / event" />
        <Legend color="bg-brand" label="Focus block (AI)" />
        <Legend color="bg-critical" label="Deadline / rescue" />
        <span className="inline-flex items-center gap-1 text-brand"><Sparkles className="h-3 w-3" /> Focus blocks are auto-scheduled</span>
      </div>

      {editingTask && (
        <TaskEditDialog open={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      )}
    </div>
  );

  function pos(iso: string) {
    const d = new Date(iso);
    const h = d.getHours() + d.getMinutes() / 60;
    return Math.min(gridHeight, Math.max(0, (h - gridStart) * HOUR_PX));
  }
}

function toBlock(e: { id: string; title: string; start: string; end: string }): ScheduleBlock {
  return { id: e.id, title: e.title, kind: "event", start: e.start, end: e.end };
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2.5 w-2.5 rounded-sm", color)} aria-hidden="true" />
      {label}
    </span>
  );
}
