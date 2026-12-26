"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/providers/demo-store";
import type { PlannerOutput } from "@/lib/intelligence";
import type {
  CalendarEvent,
  Category,
  Difficulty,
  Goal,
  GoalMilestone,
  Habit,
  HabitCadence,
  Mutation,
  Priority,
  ScheduleBlock,
  Subtask,
  Task,
} from "@/lib/types";
import type { AppSettings } from "@/lib/types";
import { dateKey } from "@/lib/utils";

let seq = 0;
function nid(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value > 1 && value <= 100) return Math.min(1, value / 100);
  return Math.max(0, Math.min(1, value));
}

function toIso(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number" && !(value instanceof Date)) {
    return null;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const VALID_NAV = new Set([
  "/dashboard",
  "/tasks",
  "/calendar",
  "/planner",
  "/chat",
  "/habits",
  "/goals",
  "/analytics",
  "/settings",
]);

function normalizeTask(partial: Partial<Task> & { title: string; deadline: string }): Task {
  const nowIso = new Date().toISOString();
  const deadline = toIso(partial.deadline) ?? nowIso;
  const category = (partial.category ?? "other") as Category;
  const difficulty = (partial.difficulty ?? "medium") as Difficulty;
  const subtasks: Subtask[] = Array.isArray(partial.subtasks)
    ? partial.subtasks.map((s) => ({
        id: s.id || nid("sub"),
        title: s.title || "Subtask",
        done: Boolean(s.done),
        estimateMin: Number.isFinite(s.estimateMin) ? Math.max(5, Math.round(s.estimateMin)) : 30,
      }))
    : [];
  return {
    id: nid("t"),
    title: partial.title.trim() || "Untitled task",
    description: partial.description,
    category,
    difficulty: ["easy", "medium", "hard"].includes(difficulty) ? difficulty : "medium",
    estimateMin: Number.isFinite(partial.estimateMin) ? Math.max(5, Math.round(partial.estimateMin!)) : 60,
    deadline,
    status: partial.status ?? "todo",
    progress: typeof partial.progress === "number" ? clamp01(partial.progress) : 0,
    subtasks,
    createdAt: partial.createdAt ?? nowIso,
    importance: partial.importance,
    preferredWindow: partial.preferredWindow,
    manualPriority: partial.manualPriority,
  };
}

function normalizeEvent(
  partial: Partial<CalendarEvent> & { title: string; start: string; end?: string }
): CalendarEvent | null {
  const startIso = toIso(partial.start);
  if (!startIso) return null;
  const startMs = new Date(startIso).getTime();
  let endIso = toIso(partial.end);
  if (!endIso || new Date(endIso).getTime() <= startMs) {
    endIso = new Date(startMs + 3_600_000).toISOString();
  }
  const kind = ["meeting", "class", "event", "personal"].includes(partial.kind ?? "")
    ? (partial.kind as CalendarEvent["kind"])
    : "event";
  return {
    id: partial.id || nid("e"),
    title: partial.title.trim() || "Untitled event",
    start: startIso,
    end: endIso,
    kind,
    location: partial.location,
  };
}

function normalizeMilestones(input: unknown, stamp: string): GoalMilestone[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === "object")
    .map((m, idx) => ({
      id: typeof m.id === "string" && m.id ? m.id : `gm-${stamp}-${idx}`,
      title: typeof m.title === "string" && m.title.trim() ? m.title.trim() : "Milestone",
      done: Boolean(m.done),
      etaWeeks: Number.isFinite(Number(m.etaWeeks)) ? Math.max(0, Math.round(Number(m.etaWeeks))) : 1,
    }));
}

function normalizeGoal(partial: Partial<Goal> & { title: string }): Goal {
  const stamp = `${Date.now()}-${++seq}`;
  const milestones = normalizeMilestones(partial.milestones, stamp);
  const targetDate =
    toIso(partial.targetDate) ?? new Date(Date.now() + 30 * 86_400_000).toISOString();
  const progress =
    typeof partial.progress === "number"
      ? clamp01(partial.progress)
      : milestones.length
        ? milestones.filter((m) => m.done).length / milestones.length
        : 0;
  return {
    id: partial.id || nid("g"),
    title: partial.title.trim() || "Untitled goal",
    description: partial.description ?? "",
    targetDate,
    progress: clamp01(progress),
    milestones,
    category: (partial.category ?? "project") as Category,
  };
}

function normalizeHabit(partial: Partial<Habit> & { name: string }): Habit {
  const cadences: HabitCadence[] = ["daily", "weekdays", "weekly"];
  const cadence = cadences.includes(partial.cadence as HabitCadence)
    ? (partial.cadence as HabitCadence)
    : "daily";
  const colors: (Priority | "brand")[] = ["critical", "high", "medium", "low", "brand"];
  const color = colors.includes(partial.color as Priority | "brand")
    ? (partial.color as Priority | "brand")
    : "brand";
  const target = Number(partial.targetPerWeek);
  return {
    id: partial.id || nid("h"),
    name: partial.name.trim() || "New habit",
    icon: partial.icon || "Sparkles",
    cadence,
    color,
    completed: Array.isArray(partial.completed)
      ? Array.from(new Set(partial.completed.filter((d): d is string => typeof d === "string")))
      : [],
    targetPerWeek: Number.isFinite(target) ? Math.max(1, Math.min(14, Math.round(target))) : 7,
  };
}

const SETTING_BOOL_KEYS = [
  "smartReminders",
  "dailyBriefing",
  "weeklyReview",
  "deadlineAlerts",
  "energyAware",
  "autoReschedule",
  "calConnected",
  "tasksConnected",
] as const;

function normalizeSettings(input: unknown): Partial<AppSettings> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const raw = input as Record<string, unknown>;
  const out: Partial<AppSettings> = {};
  const clampInt = (v: unknown, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(min, Math.min(max, Math.round(n)));
  };
  if (raw.dayStartHour !== undefined) {
    const v = clampInt(raw.dayStartHour, 0, 23);
    if (v !== undefined) out.dayStartHour = v;
  }
  if (raw.dayEndHour !== undefined) {
    const v = clampInt(raw.dayEndHour, 1, 24);
    if (v !== undefined) out.dayEndHour = v;
  }
  if (raw.maxFocusMin !== undefined) {
    const v = clampInt(raw.maxFocusMin, 15, 480);
    if (v !== undefined) out.maxFocusMin = v;
  }
  if (raw.breakMin !== undefined) {
    const v = clampInt(raw.breakMin, 0, 180);
    if (v !== undefined) out.breakMin = v;
  }
  if (
    raw.planningStyle === "relaxed" ||
    raw.planningStyle === "balanced" ||
    raw.planningStyle === "aggressive"
  ) {
    out.planningStyle = raw.planningStyle;
  }
  if (Array.isArray(raw.categories)) {
    const cats = raw.categories.filter((c): c is string => typeof c === "string");
    if (cats.length) out.categories = cats;
  }
  for (const key of SETTING_BOOL_KEYS) {
    if (typeof raw[key] === "boolean") out[key] = raw[key] as boolean;
  }
  return out;
}

export function useJarvis() {
  const router = useRouter();
  const store = useStore();

  const applyMutation = React.useCallback(
    async (m: Mutation): Promise<void> => {
      switch (m.type) {
        case "create": {
          if (m.task?.title && m.task?.deadline) {
            store.addTask(normalizeTask(m.task));
          }
          return;
        }
        case "update": {
          if (!m.id) return;
          const patch = { ...(m.updates ?? {}) };
          if (patch.progress !== undefined) patch.progress = clamp01(patch.progress);
          if (patch.status === "done") patch.progress = 1;
          else if (patch.status === "todo" && patch.progress === undefined) patch.progress = 0;
          else if (patch.progress === 1 && patch.status === undefined) patch.status = "done";
          store.updateTask(m.id, patch);
          return;
        }
        case "delete": {
          if (m.id) store.deleteTask(m.id);
          return;
        }
        case "create_event": {
          const event = m.event ? normalizeEvent(m.event) : null;
          if (event) store.addEvent(event);
          return;
        }
        case "update_event": {
          if (!m.id) return;
          const patch = { ...(m.updates ?? {}) };
          if (patch.start !== undefined) {
            const iso = toIso(patch.start);
            if (iso) patch.start = iso;
            else delete patch.start;
          }
          if (patch.end !== undefined) {
            const iso = toIso(patch.end);
            if (iso) patch.end = iso;
            else delete patch.end;
          }
          store.updateEvent(m.id, patch);
          return;
        }
        case "delete_event": {
          if (m.id) store.deleteEvent(m.id);
          return;
        }
        case "create_goal": {
          if (m.goal?.title) store.addGoal(normalizeGoal(m.goal));
          return;
        }
        case "update_goal": {
          if (!m.id) return;
          const patch = { ...(m.updates ?? {}) };
          const stamp = `${Date.now()}-${++seq}`;
          if (patch.milestones !== undefined) {
            patch.milestones = normalizeMilestones(patch.milestones, stamp);
          }
          if (patch.progress !== undefined) patch.progress = clamp01(patch.progress);
          if (patch.targetDate !== undefined) {
            const iso = toIso(patch.targetDate);
            if (iso) patch.targetDate = iso;
            else delete patch.targetDate;
          }
          store.updateGoal(m.id, patch);
          return;
        }
        case "delete_goal": {
          if (m.id) store.deleteGoal(m.id);
          return;
        }
        case "toggle_milestone": {
          if (m.goalId && m.milestoneId) store.toggleMilestone(m.goalId, m.milestoneId);
          return;
        }
        case "create_habit": {
          if (m.habit?.name) store.addHabit(normalizeHabit(m.habit));
          return;
        }
        case "update_habit": {
          if (!m.id) return;
          store.updateHabit(m.id, m.updates ?? {});
          return;
        }
        case "delete_habit": {
          if (m.id) store.deleteHabit(m.id);
          return;
        }
        case "set_habit_done": {
          if (!m.id) return;
          store.setHabitDone(m.id, m.date ?? dateKey(new Date()), m.done !== false);
          return;
        }
        case "update_settings": {
          const patch = normalizeSettings(m.updates);
          if (Object.keys(patch).length) store.updateSettings(patch);
          return;
        }
        case "pin_block": {
          if (!m.block) return;
          const startIso = toIso(m.block.start);
          if (!startIso) return;
          const startMs = new Date(startIso).getTime();
          let endIso = toIso(m.block.end);
          if (!endIso || new Date(endIso).getTime() <= startMs) {
            endIso = new Date(startMs + 3_600_000).toISOString();
          }
          const block: ScheduleBlock = {
            id: m.block.id || nid("pin"),
            title: m.block.title || "Focus block",
            kind: m.block.kind || "focus",
            start: startIso,
            end: endIso,
            taskId: m.block.taskId,
            category: m.block.category,
            rescue: m.block.rescue,
            pinned: true,
          };
          store.pinBlock(block);
          return;
        }
        case "unpin_block": {
          if (m.all) store.clearPinnedBlocks();
          else if (m.id) store.unpinBlock(m.id);
          return;
        }
        case "plan_day":
        case "plan_week": {
          await store.autoPlanDay();
          return;
        }
        case "sync_integration": {
          if (m.target === "calendar") {
            const res = await store.syncCalendar();
            if (res.ok) store.updateSettings({ calConnected: true });
          } else if (m.target === "tasks") {
            const res = await store.syncGoogleTasks();
            if (res.ok) store.updateSettings({ tasksConnected: true });
          }
          return;
        }
        case "navigate": {
          if (typeof m.path === "string" && VALID_NAV.has(m.path)) {
            router.push(m.path);
          }
          return;
        }
        case "add_subtask": {
          if (m.taskId && m.title) {
            store.addSubtask(m.taskId, m.title, m.estimateMin ?? 30);
          }
          return;
        }
        case "toggle_subtask": {
          if (!m.taskId || !m.subtaskId) return;
          if (typeof m.done === "boolean") {
            store.setSubtaskDone(m.taskId, m.subtaskId, m.done);
          } else {
            store.toggleSubtask(m.taskId, m.subtaskId);
          }
          return;
        }
        case "breakdown_task": {
          if (m.taskId) await store.breakDownTask(m.taskId);
          return;
        }
        default:
          return;
      }
    },
    [router, store]
  );

  const applyMutations = React.useCallback(
    async (mutations?: Mutation[]): Promise<void> => {
      if (!mutations?.length) return;
      for (const mutation of mutations) {
        try {
          await applyMutation(mutation);
        } catch {
          // One failed mutation shouldn't block the others.
        }
      }
    },
    [applyMutation]
  );

  const applyResponse = React.useCallback(
    async (res: PlannerOutput): Promise<void> => {
      await applyMutations(res.mutations);
      const hasPlanMutation = (res.mutations ?? []).some(
        (m) => m.type === "plan_day" || m.type === "plan_week"
      );
      if (res.schedule && !hasPlanMutation) {
        // A planner response carries a refreshed schedule — update the planner
        // state without waiting on the network round-trip.
        void store.autoPlanDay();
      }
    },
    [applyMutations, store]
  );

  return { applyMutations, applyResponse };
}
