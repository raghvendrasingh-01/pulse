"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Coffee, CalendarClock, Zap, Sparkles, Lock, Unlock, GripVertical } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useStore } from "@/components/providers/demo-store";
import { formatTime, formatDuration, cn } from "@/lib/utils";
import type { ScheduleBlock } from "@/lib/types";

const KIND_STYLE = {
  focus: { icon: Sparkles, ring: "text-brand", chip: "bg-brand/15 text-brand", label: "Focus" },
  task: { icon: Sparkles, ring: "text-brand", chip: "bg-brand/15 text-brand", label: "Task" },
  event: { icon: CalendarClock, ring: "text-medium", chip: "bg-medium/15 text-medium", label: "Event" },
  break: { icon: Coffee, ring: "text-low", chip: "bg-low/15 text-low", label: "Break" },
  buffer: { icon: Coffee, ring: "text-subtle", chip: "bg-surface-2 text-subtle", label: "Buffer" },
} as const;

function TimelineBlockRow({
  block,
  index,
  now,
  onPinToggle,
}: {
  block: ScheduleBlock;
  index: number;
  now: Date;
  onPinToggle: (b: ScheduleBlock) => void;
}) {
  const isFocus = block.kind === "focus";
  const { attributes, listeners, setNodeRef: setDragRef, isDragging } = useDraggable({
    id: block.id,
    disabled: !isFocus,
    data: { block },
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: block.id,
    disabled: !isFocus,
  });

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      setDragRef(node);
      setDropRef(node);
    },
    [setDragRef, setDropRef]
  );

  const style = KIND_STYLE[block.kind];
  const Icon = block.rescue ? Zap : style.icon;
  const mins = (new Date(block.end).getTime() - new Date(block.start).getTime()) / 60000;
  const live =
    new Date(block.start).getTime() <= now.getTime() &&
    new Date(block.end).getTime() > now.getTime();

  return (
    <motion.div
      ref={setRefs}
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: isDragging ? 0.35 : 1, x: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.4) }}
      className="relative flex min-w-0 items-stretch gap-2.5 sm:gap-4"
    >
      <div className="w-14 shrink-0 pt-2 text-right font-mono text-[9px] tabular-nums text-subtle sm:w-24 sm:text-[11px]">
        {formatTime(block.start)}
      </div>
      <div className="relative z-10 flex w-5 shrink-0 justify-center pt-2.5 sm:w-6">
        <span
          className={cn(
            "grid h-6 w-6 place-items-center rounded-full border-2 border-bg bg-surface-2",
            block.rescue ? "text-critical" : style.ring
          )}
        >
          <Icon className="h-3 w-3" />
        </span>
      </div>
      <div
        className={cn(
          "mb-1 flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-2.5 py-2.5 transition-all sm:gap-3 sm:px-3.5",
          live ? "border-brand/50 bg-brand/10" : "border-border bg-bg/60",
          block.rescue && "border-critical/40 bg-critical/8",
          block.pinned && "border-brand/40 ring-1 ring-brand/30",
          isOver && isFocus && "border-brand-2 bg-brand-2/10 ring-2 ring-brand-2/40"
        )}
      >
        {isFocus && (
          <button
            type="button"
            aria-label={`Drag focus block: ${block.title}`}
            className="grid h-6 w-5 shrink-0 cursor-grab touch-none place-items-center rounded text-subtle transition hover:bg-surface-2 hover:text-fg active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{block.title}</p>
          <p className="truncate font-mono text-[9px] tabular-nums text-subtle sm:text-[11px]">
            {formatTime(block.start)}–{formatTime(block.end)} · {formatDuration(mins)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {live && (
            <span className="hidden items-center gap-1 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-medium text-brand-2 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-2" /> Now
            </span>
          )}
          {block.rescue && !live ? (
            <span className="hidden rounded-md bg-critical/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-critical sm:inline-flex">
              RESCUE
            </span>
          ) : (
            !live && (
              <span className={cn("hidden rounded-md px-1.5 py-0.5 text-[10px] font-medium sm:inline-flex", style.chip)}>
                {style.label}
              </span>
            )
          )}

          {isFocus && (
            <button
              type="button"
              onClick={() => onPinToggle(block)}
              aria-label={block.pinned ? `Unpin ${block.title}` : `Pin ${block.title}`}
              aria-pressed={!!block.pinned}
              className={cn(
                "grid h-7 w-7 place-items-center rounded-lg transition hover:bg-surface-2",
                block.pinned ? "text-brand-2" : "text-subtle hover:text-fg"
              )}
              title={block.pinned ? "Unpin block" : "Pin block to time slot"}
            >
              {block.pinned ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function ScheduleTimeline({ blocks, now }: { blocks: ScheduleBlock[]; now: Date }) {
  const { pinBlock, unpinBlock, swapScheduleBlocks } = useStore();
  const [activeBlock, setActiveBlock] = React.useState<ScheduleBlock | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor)
  );

  if (blocks.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border py-16 text-center text-sm text-subtle">
        No blocks scheduled — add tasks and Pulse will fill the gaps.
      </div>
    );
  }

  function handleDragStart(event: DragStartEvent) {
    const found = blocks.find((b) => b.id === event.active.id);
    if (found) setActiveBlock(found);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveBlock(null);
    if (over && active.id !== over.id) {
      swapScheduleBlocks(String(active.id), String(over.id));
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="relative pl-1 sm:pl-3">
        <div className="absolute bottom-2 left-[4.6rem] top-2 w-px bg-border sm:left-[7.25rem]" />
        <div className="space-y-2">
          {blocks.map((b, i) => (
            <TimelineBlockRow
              key={b.id}
              block={b}
              index={i}
              now={now}
              onPinToggle={(blk) => (blk.pinned ? unpinBlock(blk.id) : pinBlock(blk))}
            />
          ))}
        </div>
      </div>

      <DragOverlay>
        {activeBlock ? (
          <div className="flex items-center gap-3 rounded-xl border border-brand bg-surface px-4 py-2.5 shadow-2xl">
            <GripVertical className="h-3.5 w-3.5 text-brand-2" />
            <div>
              <p className="text-sm font-medium text-fg">{activeBlock.title}</p>
              <p className="truncate font-mono text-[9px] tabular-nums text-subtle sm:text-[11px]">
                {formatTime(activeBlock.start)}–{formatTime(activeBlock.end)}
              </p>
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
