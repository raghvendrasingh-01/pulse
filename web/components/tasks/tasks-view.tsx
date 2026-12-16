"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, LayoutGrid, List, Filter, GripVertical } from "lucide-react";
import { useStore } from "@/components/providers/demo-store";
import { Button } from "@/components/ui/button";
import { TaskCard } from "./task-card";
import { TaskCreateDialog } from "./task-create-dialog";
import { PRIORITY_LABEL } from "@/lib/ui-maps";
import type { Category, Priority, TaskWithIntel } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
  useDroppable,
  useDraggable,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";

const PRIORITIES: Priority[] = ["critical", "high", "medium", "low"];
const PRIORITY_ACCENT: Record<Priority, string> = {
  critical: "text-critical",
  high: "text-high",
  medium: "text-medium",
  low: "text-low",
};

function DroppableColumn({ id, children }: { id: string; children: React.ReactNode }) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-[120px] space-y-2.5 rounded-lg border border-transparent p-0.5 transition-all",
        isOver && "border-brand/50 bg-brand/[0.06]"
      )}
    >
      {children}
    </div>
  );
}

function DraggableTask({ task, defaultOpen }: { task: TaskWithIntel; defaultOpen?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="relative">
      <TaskCard
        task={task}
        defaultOpen={defaultOpen}
        dragHandle={
          <button
            type="button"
            aria-label="Drag task"
            className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded text-subtle transition hover:bg-surface-2 hover:text-fg active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        }
      />
    </div>
  );
}

export function TasksView() {
  const { tasksDerived, updateTask, settings } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [view, setView] = React.useState<"board" | "list">("board");
  const [cat, setCat] = React.useState<Category | "all">("all");
  const [showDone, setShowDone] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const focusId = searchParams.get("focus");
  const newParam = searchParams.get("new");
  const isDialogOpen = dialogOpen || Boolean(newParam);

  function closeCreateDialog() {
    setDialogOpen(false);
    if (newParam) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("new");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }

  const [activeTask, setActiveTask] = React.useState<TaskWithIntel | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor)
  );

  const filtered = tasksDerived.filter((t) => (cat === "all" ? true : t.category === cat));
  const open = filtered.filter((t) => t.status !== "done");
  const doneList = filtered.filter((t) => t.status === "done");

  const handleDragStart = (event: DragStartEvent) => {
    const task = open.find((t) => t.id === event.active.id);
    if (task) setActiveTask(task);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);

    if (over && over.id) {
      const targetPriority = over.id as Priority;
      if (!PRIORITIES.includes(targetPriority)) return;
      const task = open.find((t) => t.id === active.id);
      if (task && task.priorityResult.priority !== targetPriority) {
        updateTask(task.id, { manualPriority: targetPriority });
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brand">Priority lanes</p>
          <h2 className="mt-1.5 font-display text-[clamp(1.9rem,2.6vw,2.5rem)] leading-none tracking-[-0.03em] text-fg">
            What deserves today.
          </h2>
          <p className="mt-2 text-xs text-subtle">
            <span className="font-mono tabular-nums text-fg">{open.length}</span> open · drag across lanes to override
          </p>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-muted">
            <Filter className="h-3.5 w-3.5" />
            <select
              value={cat}
              aria-label="Filter tasks by category"
              onChange={(e) => setCat(e.target.value as Category | "all")}
              className="cursor-pointer rounded-sm bg-transparent text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <option value="all">All categories</option>
              {settings.categories.map((c) => (
                <option key={c} value={c}>
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex rounded-xl border border-border bg-bg-elevated p-0.5">
            {(["board", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-lg transition",
                  view === v ? "bg-surface-2 text-fg" : "text-subtle hover:text-fg"
                )}
                aria-label={`${v} view`}
                aria-pressed={view === v}
              >
                {v === "board" ? <LayoutGrid className="h-4 w-4" /> : <List className="h-4 w-4" />}
              </button>
            ))}
          </div>

          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" /> New task
          </Button>
        </div>
      </div>

      {view === "board" ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
            {PRIORITIES.map((p) => {
              const items = open.filter((t) => t.priorityResult.priority === p);
              return (
                <div
                  key={p}
                  className="space-y-2.5 rounded-xl border border-paper/10 bg-surface/40 p-3"
                >
                  <div className="flex items-center justify-between border-b border-paper/10 px-1 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className={cn("h-1.5 w-1.5 bg-current", PRIORITY_ACCENT[p])} />
                      <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-fg">
                        {PRIORITY_LABEL[p]}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] tabular-nums text-subtle">
                      {String(items.length).padStart(2, "0")}
                    </span>
                  </div>

                  <DroppableColumn id={p}>
                    {items.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-paper/12 py-8 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">
                        Drop here
                      </div>
                    ) : (
                      items.map((t) => (
                        <DraggableTask
                          key={`${t.id}:${t.id === focusId ? "focus" : "closed"}`}
                          task={t}
                          defaultOpen={t.id === focusId}
                        />
                      ))
                    )}
                  </DroppableColumn>
                </div>
              );
            })}
          </div>

          <DragOverlay>
            {activeTask ? (
              <div className="cursor-grabbing rounded-2xl shadow-2xl ring-2 ring-brand/60">
                <TaskCard task={activeTask} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="mx-auto max-w-3xl space-y-2.5">
          {open.map((t) => (
            <TaskCard
              key={`${t.id}:${t.id === focusId ? "focus" : "closed"}`}
              task={t}
              defaultOpen={t.id === focusId}
            />
          ))}
        </div>
      )}

      {doneList.length > 0 && (
        <div className="mx-auto max-w-3xl">
          <button
            type="button"
            onClick={() => setShowDone((s) => !s)}
            aria-expanded={showDone}
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-subtle transition hover:text-fg"
          >
            {showDone ? "Hide" : "Show"} completed ({doneList.length})
          </button>
          {showDone && (
            <div className="space-y-2.5">
              {doneList.map((t: TaskWithIntel) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          )}
        </div>
      )}

      <TaskCreateDialog open={isDialogOpen} onClose={closeCreateDialog} />
    </div>
  );
}
