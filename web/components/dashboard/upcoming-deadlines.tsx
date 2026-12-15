"use client";

import { CalendarClock } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { Widget } from "./widget";
import { CATEGORY_META } from "@/lib/ui-maps";
import { formatDate, formatTime, relativeTime, cn } from "@/lib/utils";
import { TaskEditDialog } from "@/components/tasks/task-edit-dialog";
import type { TaskWithIntel } from "@/lib/types";
import * as React from "react";

export function UpcomingDeadlines() {
  const { tasksDerived, now } = useStore();
  const [editingTask, setEditingTask] = React.useState<TaskWithIntel | null>(null);
  const deadlines = tasksDerived
    .filter((t) => t.status !== "done")
    .slice()
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 5);

  return (
    <Widget title="Upcoming deadlines" icon={CalendarClock} href="/tasks">
      <div className="space-y-1">
        {deadlines.length === 0 && (
          <p className="rounded-xl border border-dashed border-border bg-bg/50 px-3 py-6 text-center text-sm text-subtle">
            No upcoming deadlines. Add a task to get started.
          </p>
        )}
        {deadlines.map((t) => {
          const meta = CATEGORY_META[t.category] ?? CATEGORY_META.other;
          const soon = new Date(t.deadline).getTime() - now.getTime() < 12 * 3_600_000;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setEditingTask(t)}
              aria-label={`Edit task ${t.title}`}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-surface/60"
            >
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", meta.bg)}>
                <meta.icon className={cn("h-4 w-4", meta.text)} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-fg">{t.title}</p>
                <p className="font-mono text-[11px] tabular-nums text-subtle">
                  {formatDate(t.deadline)} · {formatTime(t.deadline)}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-md px-2 py-1 font-mono text-[11px] font-medium tabular-nums",
                  soon ? "bg-critical/12 text-critical" : "bg-surface-2 text-muted"
                )}
              >
                {relativeTime(t.deadline, now)}
              </span>
            </button>
          );
        })}
      </div>
      {editingTask && (
        <TaskEditDialog open={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      )}
    </Widget>
  );
}
