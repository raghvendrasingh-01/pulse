"use client";

import * as React from "react";
import { Flame, Check } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { Widget } from "./widget";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CATEGORY_META } from "@/lib/ui-maps";
import { relativeTime, cn } from "@/lib/utils";
import { TaskEditDialog } from "@/components/tasks/task-edit-dialog";
import type { TaskWithIntel } from "@/lib/types";

export function UrgentTasks() {
  const { tasksDerived, completeTask, now } = useStore();
  const [editingTask, setEditingTask] = React.useState<TaskWithIntel | null>(null);

  const tasks = tasksDerived
    .filter((t) => t.status !== "done")
    .filter((t) => {
      const days = (new Date(t.deadline).getTime() - now.getTime()) / (1000 * 3600 * 24);
      return t.priorityResult.priority === "critical" || t.priorityResult.priority === "high" || days <= 3;
    })
    .slice(0, 5);

  return (
    <Widget title="Urgent tasks" icon={Flame} href="/tasks">
      <div className="space-y-2">
        {tasks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-paper/12 bg-bg/50 px-3 py-6 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">
            No urgent tasks right now. All clear.
          </div>
        ) : (
          tasks.map((t) => {
            const meta = CATEGORY_META[t.category] ?? CATEGORY_META.other;
            const overdue = new Date(t.deadline).getTime() < now.getTime();
            return (
              <div
                key={t.id}
                className={cn(
                  "group flex min-w-0 items-center gap-2.5 rounded-lg border bg-bg/60 px-2.5 py-2.5 transition-colors hover:bg-surface-2/60",
                  overdue ? "border-critical/40 bg-critical/8" : "border-paper/10"
                )}
              >
                <button
                  type="button"
                  onClick={() => completeTask(t.id)}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-paper/20 text-transparent transition-all hover:border-success hover:text-success"
                  aria-label={`Mark ${t.title} complete`}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-md", meta.bg)}>
                  <meta.icon className={cn("h-4 w-4", meta.text)} />
                </span>
                <button
                  type="button"
                  onClick={() => setEditingTask(t)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-sm font-medium text-fg">{t.title}</span>
                  <span className="mt-1 flex items-center gap-2">
                    <Badge tone={t.priorityResult.priority} className="scale-90">
                      {t.priorityResult.priority}
                    </Badge>
                    <span
                      className={cn(
                        "font-mono text-[10px] tabular-nums",
                        overdue ? "text-critical" : "text-subtle"
                      )}
                    >
                      due {relativeTime(t.deadline, now)}
                    </span>
                  </span>
                </button>
                <div className="hidden w-20 shrink-0 sm:block">
                  <Progress
                    value={t.progress}
                    label={`${t.title}: ${Math.round(t.progress * 100)}% complete`}
                  />
                  <div className="mt-1 text-right font-mono text-[10px] tabular-nums text-subtle">
                    {Math.round(t.progress * 100)}%
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      {editingTask && (
        <TaskEditDialog open={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      )}
    </Widget>
  );
}
