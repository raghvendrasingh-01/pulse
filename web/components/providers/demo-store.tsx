"use client";

import * as React from "react";
import { buildSeed, type Seed } from "@/lib/seed/data";
import {
  computePriority,
  computeRisk,
  generateSchedule,
} from "@/lib/intelligence";
import { analyzeTaskRemote, scheduleRemote } from "@/lib/ai/adapter";
import { apiFetch } from "@/lib/api-client";
import { useAuthSession, useAuthToken } from "@/components/providers/auth-provider";
import type {
  Task,
  Subtask,
  Habit,
  Goal,
  CalendarEvent,
  ChatMessage,
  ActivityItem,
  ScheduleBlock,
  TaskWithIntel,
  AppSettings,
} from "@/lib/types";

export type { AppSettings };

export interface SyncResult {
  ok: boolean;
  needsReauth?: boolean;
  error?: string;
}

const GTASK_PREFIX = "gtask-";

interface StoreValue extends Seed {
  now: Date;
  tasksDerived: TaskWithIntel[];
  schedule: ScheduleBlock[];
  pinnedBlocks: ScheduleBlock[];
  settings: AppSettings;
  isPlanning: boolean;
  breakingDownId: string | null;
  lastPlannedAt: number;
  updateSettings: (s: Partial<AppSettings>) => void;
  addTask: (t: Task) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleSubtask: (taskId: string, subId: string) => void;
  breakDownTask: (taskId: string) => Promise<Subtask[]>;
  completeTask: (id: string) => void;
  setProgress: (id: string, progress: number) => void;
  toggleHabit: (id: string, day: string) => void;
  addHabit: (h: Habit) => void;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  setHabitDone: (id: string, day: string, done: boolean) => void;
  addGoal: (g: Goal) => void;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  addEvent: (e: CalendarEvent) => void;
  updateEvent: (id: string, patch: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;
  addSubtask: (taskId: string, title: string, estimateMin?: number) => void;
  setSubtaskDone: (taskId: string, subId: string, done: boolean) => void;
  pushChat: (m: ChatMessage) => void;
  deleteTask: (id: string) => void;
  pinBlock: (b: ScheduleBlock) => void;
  unpinBlock: (id: string) => void;
  clearPinnedBlocks: () => void;
  swapScheduleBlocks: (sourceId: string, targetId: string) => void;
  autoPlanDay: () => Promise<void>;
  regenerate: () => void;
  resetData: () => void;
  loadDemoWorkspace: () => void;
  syncCalendar: () => Promise<SyncResult>;
  syncGoogleTasks: () => Promise<SyncResult>;
}

const DEFAULT_SETTINGS: AppSettings = {
  dayStartHour: 8,
  dayEndHour: 22,
  maxFocusMin: 90,
  breakMin: 15,
  planningStyle: "balanced",
  categories: ["study", "work", "project", "interview", "personal", "health", "finance", "other"],
  smartReminders: true,
  dailyBriefing: true,
  weeklyReview: true,
  deadlineAlerts: true,
  energyAware: true,
  autoReschedule: true,
};

const emptySubscribe = () => () => {};

function readJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const Ctx = React.createContext<StoreValue | null>(null);

export function useStore() {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useStore must be used within <DemoStoreProvider>");
  return v;
}

export function DemoStoreProvider({ children }: { children: React.ReactNode }) {
  const mounted = React.useSyncExternalStore(emptySubscribe, () => true, () => false);
  const { user, isSignedIn, markSessionExpired } = useAuthSession();
  const getToken = useAuthToken();

  const storagePrefix = isSignedIn ? `pulse-user-${user.id}` : "pulse-demo";
  const seedKey = `${storagePrefix}-seed`;
  const pinnedKey = `${storagePrefix}-pinned`;
  const settingsKey = `${storagePrefix}-settings`;

  const [now] = React.useState(() => new Date());
  const [seed, setSeed] = React.useState<Seed>(() => {
    if (typeof window !== "undefined") {
      const legacy = localStorage.getItem("pulse-seed");
      const scoped = localStorage.getItem(seedKey);
      if (scoped) {
        try {
          return JSON.parse(scoped) as Seed;
        } catch {
          return buildSeed(new Date());
        }
      }
      if (!isSignedIn && legacy) {
        try {
          return JSON.parse(legacy) as Seed;
        } catch {
          return buildSeed(new Date());
        }
      }
    }
    return buildSeed(new Date());
  });
  const [pinnedBlocks, setPinnedBlocks] = React.useState<ScheduleBlock[]>(() =>
    readJsonStorage<ScheduleBlock[]>(pinnedKey, readJsonStorage<ScheduleBlock[]>("pulse-pinned", []))
  );
  const [settings, setSettings] = React.useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...readJsonStorage<Partial<AppSettings>>(
      settingsKey,
      readJsonStorage<Partial<AppSettings>>("pulse-settings", {})
    ),
  }));

  const [scheduleNonce, setScheduleNonce] = React.useState(0);
  const [isPlanning, setIsPlanning] = React.useState(false);
  const [breakingDownId, setBreakingDownId] = React.useState<string | null>(null);
  const [lastPlannedAt, setLastPlannedAt] = React.useState(0);
  const seedRef = React.useRef<Seed>(seed);
  React.useEffect(() => {
    seedRef.current = seed;
  }, [seed]);

  const prevPrefixRef = React.useRef(storagePrefix);
  React.useEffect(() => {
    if (prevPrefixRef.current !== storagePrefix) {
      prevPrefixRef.current = storagePrefix;
      const nextSeed = readJsonStorage<Seed | null>(seedKey, null) ?? buildSeed(now);
      const nextPinned = readJsonStorage<ScheduleBlock[]>(pinnedKey, []);
      const nextSettings = {
        ...DEFAULT_SETTINGS,
        ...readJsonStorage<Partial<AppSettings>>(settingsKey, {}),
      };
      queueMicrotask(() => {
        setSeed(nextSeed);
        setPinnedBlocks(nextPinned);
        setSettings(nextSettings);
      });
    }
  }, [storagePrefix, seedKey, pinnedKey, settingsKey, now]);

  React.useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(seedKey, JSON.stringify(seed));
  }, [seed, mounted, seedKey]);

  React.useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(pinnedKey, JSON.stringify(pinnedBlocks));
  }, [pinnedBlocks, mounted, pinnedKey]);

  React.useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(settingsKey, JSON.stringify(settings));
  }, [settings, mounted, settingsKey]);

  React.useEffect(() => {
    if (!mounted || !isSignedIn || !process.env.NEXT_PUBLIC_API_URL) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(
          "/tasks",
          { method: "GET" },
          { getToken, userId: user.id, onUnauthorized: markSessionExpired }
        );
        if (!res.ok || cancelled) return;
        const rows = (await res.json()) as Record<string, unknown>[];
        if (!Array.isArray(rows) || rows.length === 0 || cancelled) return;
        const mapped: Task[] = rows.map((row) => ({
          id: String(row.id),
          title: String(row.title ?? "Untitled"),
          description: row.description ? String(row.description) : undefined,
          category: (row.category as Task["category"]) ?? "other",
          difficulty: (row.difficulty as Task["difficulty"]) ?? "medium",
          estimateMin: Number(row.estimate_min ?? row.estimateMin ?? 60),
          deadline: String(row.deadline ?? now.toISOString()),
          status: (row.status as Task["status"]) ?? "todo",
          progress: Number(row.progress ?? 0),
          subtasks: Array.isArray(row.subtasks) ? (row.subtasks as Subtask[]) : [],
          createdAt: String(row.created_at ?? row.createdAt ?? now.toISOString()),
          importance: row.importance ? Number(row.importance) : undefined,
          preferredWindow: row.preferred_window as Task["preferredWindow"],
        }));
        setSeed((s) => ({ ...s, tasks: mapped }));
      } catch {
        return;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mounted, isSignedIn, user.id, getToken, markSessionExpired, now]);

  const addActivity = React.useCallback(
    (item: ActivityItem) =>
      setSeed((s) => ({ ...s, activity: [item, ...s.activity].slice(0, 30) })),
    []
  );

  const resetData = React.useCallback(() => {
    setSeed({
      tasks: [],
      events: [],
      goals: [],
      habits: [],
      activity: [],
      history: [],
      chat: [],
    });
    setPinnedBlocks([]);
  }, []);

  const loadDemoWorkspace = React.useCallback(() => {
    setSeed(buildSeed(new Date()));
    setPinnedBlocks([]);
    setScheduleNonce((n) => n + 1);
  }, []);

  const parseSyncError = React.useCallback(async (res: Response, fallback: string): Promise<SyncResult> => {
    const errObj = (await res.json().catch(() => null)) as
      | { error?: unknown; needsReauth?: unknown }
      | null;
    const error = typeof errObj?.error === "string" && errObj.error ? errObj.error : fallback;
    const needsReauth =
      typeof errObj?.needsReauth === "boolean"
        ? errObj.needsReauth
        : res.status === 403;
    return { ok: false, needsReauth, error };
  }, []);

  const syncCalendar = React.useCallback(async (): Promise<SyncResult> => {
    if (!isSignedIn) {
      return {
        ok: false,
        needsReauth: false,
        error: "Sign in to sync with Google Calendar.",
      };
    }
    try {
      const res = await fetch("/api/calendar", { cache: "no-store" });
      if (!res.ok) {
        const failure = await parseSyncError(res, "Calendar sync failed.");
        addActivity({
          id: `act-cal-err-${Date.now()}`,
          kind: "missed",
          text: failure.error || "Calendar sync failed",
          at: new Date().toISOString(),
        });
        return failure;
      }
      const data = (await res.json()) as { events?: Seed["events"] };
      if (data.events) {
        setSeed((s) => ({ ...s, events: data.events! }));
        addActivity({
          id: `act-cal-${Date.now()}`,
          kind: "completed",
          text: `Synced ${data.events.length} Google Calendar events`,
          at: new Date().toISOString(),
        });
      }
      return { ok: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Calendar sync failed.";
      addActivity({
        id: `act-cal-err-${Date.now()}`,
        kind: "missed",
        text: "Calendar sync failed",
        at: new Date().toISOString(),
      });
      return { ok: false, error: message };
    }
  }, [isSignedIn, parseSyncError, addActivity]);

  const syncGoogleTasks = React.useCallback(async (): Promise<SyncResult> => {
    if (!isSignedIn) {
      return {
        ok: false,
        needsReauth: false,
        error: "Sign in to sync with Google Tasks.",
      };
    }
    try {
      const res = await fetch("/api/tasks", { cache: "no-store" });
      if (!res.ok) {
        const failure = await parseSyncError(res, "Google Tasks sync failed.");
        addActivity({
          id: `act-gtasks-err-${Date.now()}`,
          kind: "missed",
          text: failure.error || "Google Tasks sync failed",
          at: new Date().toISOString(),
        });
        return failure;
      }
      const data = (await res.json()) as { tasks?: Task[] };
      if (data.tasks) {
        setSeed((s) => {
          const googleTasksMap = new Map<string, Task>(data.tasks!.map((t) => [t.id, t]));
          const updatedPulseTasks = s.tasks
            .filter((t) => !t.id.startsWith(GTASK_PREFIX) || googleTasksMap.has(t.id))
            .map((t) => {
              if (!t.id.startsWith(GTASK_PREFIX)) return t;
              const remote = googleTasksMap.get(t.id);
              if (!remote) return t;
              return {
                ...t,
                title: remote.title,
                description: remote.description,
                deadline: remote.deadline,
                status: remote.status,
                progress: remote.progress,
              };
            });
          const existingIds = new Set(s.tasks.map((t) => t.id));
          const brandNewTasks = data.tasks!.filter((t) => !existingIds.has(t.id));
          return { ...s, tasks: [...updatedPulseTasks, ...brandNewTasks] };
        });
        addActivity({
          id: `act-gtasks-${Date.now()}`,
          kind: "completed",
          text: `Synced ${data.tasks.length} Google Tasks`,
          at: new Date().toISOString(),
        });
      }
      return { ok: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Google Tasks sync failed.";
      addActivity({
        id: `act-gtasks-err-${Date.now()}`,
        kind: "missed",
        text: "Tasks sync failed",
        at: new Date().toISOString(),
      });
      return { ok: false, error: message };
    }
  }, [isSignedIn, parseSyncError, addActivity]);

  const mutateGoogleCalendar = React.useCallback(
    async (
      method: "POST" | "PATCH" | "DELETE",
      payload: { id?: string; title?: string; start?: string; end?: string; location?: string },
      onSuccess?: (event?: CalendarEvent) => void,
      onError?: () => void
    ) => {
      if (!isSignedIn || !settings.calConnected) return;
      try {
        const url =
          method === "DELETE" && payload.id
            ? `/api/calendar?id=${encodeURIComponent(payload.id)}`
            : "/api/calendar";
        const res = await fetch(url, {
          method,
          headers: method === "DELETE" ? undefined : { "Content-Type": "application/json" },
          body: method === "DELETE" ? undefined : JSON.stringify(payload),
        });
        if (!res.ok) {
          const failure = await parseSyncError(res, "Google Calendar update failed.");
          onError?.();
          addActivity({
            id: `act-cal-mut-err-${Date.now()}`,
            kind: "missed",
            text: failure.error || "Google Calendar update failed",
            at: new Date().toISOString(),
          });
          return;
        }
        if (method === "DELETE") {
          onSuccess?.();
        } else {
          const data = (await res.json()) as { event?: CalendarEvent };
          onSuccess?.(data.event);
        }
      } catch {
        onError?.();
        addActivity({
          id: `act-cal-mut-err-${Date.now()}`,
          kind: "missed",
          text: "Google Calendar update failed",
          at: new Date().toISOString(),
        });
      }
    },
    [isSignedIn, settings.calConnected, parseSyncError, addActivity]
  );

  const mutateGoogleTask = React.useCallback(
    async (
      method: "POST" | "PATCH" | "DELETE",
      payload: {
        id?: string;
        title?: string;
        description?: string;
        deadline?: string;
        status?: Task["status"];
      },
      onSuccess?: (task?: Task) => void,
      onError?: () => void
    ) => {
      if (!isSignedIn || !settings.tasksConnected) return;
      try {
        const url =
          method === "DELETE" && payload.id
            ? `/api/tasks?id=${encodeURIComponent(payload.id)}`
            : "/api/tasks";
        const res = await fetch(url, {
          method,
          headers: method === "DELETE" ? undefined : { "Content-Type": "application/json" },
          body: method === "DELETE" ? undefined : JSON.stringify(payload),
        });
        if (!res.ok) {
          const failure = await parseSyncError(res, "Google Tasks update failed.");
          onError?.();
          addActivity({
            id: `act-gtask-mut-err-${Date.now()}`,
            kind: "missed",
            text: failure.error || "Google Tasks update failed",
            at: new Date().toISOString(),
          });
          return;
        }
        if (method === "DELETE") {
          onSuccess?.();
        } else {
          const data = (await res.json()) as { task?: Task };
          onSuccess?.(data.task);
        }
      } catch {
        onError?.();
        addActivity({
          id: `act-gtask-mut-err-${Date.now()}`,
          kind: "missed",
          text: "Google Tasks update failed",
          at: new Date().toISOString(),
        });
      }
    },
    [isSignedIn, settings.tasksConnected, parseSyncError, addActivity]
  );

  const persistTaskRemote = React.useCallback(
    async (method: "POST" | "PATCH" | "DELETE", path: string, body?: Record<string, unknown>) => {
      if (!isSignedIn || !process.env.NEXT_PUBLIC_API_URL) return;
      try {
        await apiFetch(
          path,
          {
            method,
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
          },
          { getToken, userId: user.id, onUnauthorized: markSessionExpired }
        );
      } catch {
        return;
      }
    },
    [isSignedIn, getToken, user.id, markSessionExpired]
  );

  const addTask = React.useCallback(
    (t: Task) => {
      setSeed((s) => ({ ...s, tasks: [t, ...s.tasks] }));
      addActivity({
        id: `act-${t.id}`,
        kind: "created",
        text: `Added "${t.title}"`,
        at: new Date().toISOString(),
      });
      void persistTaskRemote("POST", "/tasks", {
        title: t.title,
        description: t.description ?? null,
        category: t.category,
        difficulty: t.difficulty,
        estimate_min: t.estimateMin,
        deadline: t.deadline,
        status: t.status,
        progress: t.progress,
        importance: t.importance ?? null,
        preferred_window: t.preferredWindow ?? null,
      });
      if (isSignedIn && settings.tasksConnected && !t.id.startsWith(GTASK_PREFIX)) {
        void mutateGoogleTask(
          "POST",
          {
            title: t.title,
            description: t.description,
            deadline: t.deadline,
          },
          (created) => {
            if (!created) return;
            setSeed((s) => {
              const alreadyExists = s.tasks.some((item) => item.id === created.id);
              if (alreadyExists) {
                return { ...s, tasks: s.tasks.filter((item) => item.id !== t.id) };
              }
              return {
                ...s,
                tasks: s.tasks.map((item) =>
                  item.id === t.id
                    ? {
                        ...item,
                        id: created.id,
                        title: created.title,
                        description: created.description ?? item.description,
                        deadline: created.deadline || item.deadline,
                      }
                    : item
                ),
              };
            });
          }
        );
      }
    },
    [addActivity, persistTaskRemote, isSignedIn, settings.tasksConnected, mutateGoogleTask]
  );

  const updateTask = React.useCallback(
    (id: string, patch: Partial<Task>) => {
      const previous = seedRef.current.tasks.find((t) => t.id === id);
      setSeed((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
      const remotePatch: Record<string, unknown> = {};
      if (patch.title !== undefined) remotePatch.title = patch.title;
      if (patch.description !== undefined) remotePatch.description = patch.description;
      if (patch.category !== undefined) remotePatch.category = patch.category;
      if (patch.difficulty !== undefined) remotePatch.difficulty = patch.difficulty;
      if (patch.estimateMin !== undefined) remotePatch.estimate_min = patch.estimateMin;
      if (patch.deadline !== undefined) remotePatch.deadline = patch.deadline;
      if (patch.status !== undefined) remotePatch.status = patch.status;
      if (patch.progress !== undefined) remotePatch.progress = patch.progress;
      if (Object.keys(remotePatch).length > 0 && /^[0-9a-f-]{36}$/i.test(id)) {
        void persistTaskRemote("PATCH", `/tasks/${id}`, remotePatch);
      }
      if (
        isSignedIn &&
        settings.tasksConnected &&
        id.startsWith(GTASK_PREFIX) &&
        (patch.title !== undefined ||
          patch.description !== undefined ||
          patch.deadline !== undefined ||
          patch.status !== undefined)
      ) {
        void mutateGoogleTask(
          "PATCH",
          {
            id,
            title: patch.title,
            description: patch.description,
            deadline: patch.deadline,
            status: patch.status,
          },
          undefined,
          () => {
            if (!previous) return;
            setSeed((s) => ({
              ...s,
              tasks: s.tasks.map((t) => (t.id === id ? previous : t)),
            }));
          }
        );
      }
    },
    [persistTaskRemote, isSignedIn, settings.tasksConnected, mutateGoogleTask]
  );

  const toggleSubtask = React.useCallback((taskId: string, subId: string) => {
    setSeed((s) => ({
      ...s,
      tasks: s.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const subtasks: Subtask[] = t.subtasks.map((sub) =>
          sub.id === subId ? { ...sub, done: !sub.done } : sub
        );
        const done = subtasks.filter((x) => x.done).length;
        const progress = subtasks.length ? done / subtasks.length : t.progress;
        let status = t.status;
        if (progress >= 1) status = "done";
        else if (t.status === "done") status = progress > 0 ? "in_progress" : "todo";
        else if (t.status === "todo" && progress > 0) status = "in_progress";
        return { ...t, subtasks, progress, status };
      }),
    }));
  }, []);

  const addSubtask = React.useCallback(
    (taskId: string, title: string, estimateMin = 30) => {
      const clean = title.trim();
      if (!clean) return;
      setSeed((s) => ({
        ...s,
        tasks: s.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const subtask: Subtask = {
            id: `sub-${taskId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: clean,
            done: false,
            estimateMin: Math.max(5, Math.round(estimateMin)),
          };
          return { ...t, subtasks: [...t.subtasks, subtask] };
        }),
      }));
    },
    []
  );

  const setSubtaskDone = React.useCallback(
    (taskId: string, subId: string, done: boolean) => {
      setSeed((s) => ({
        ...s,
        tasks: s.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const subtasks: Subtask[] = t.subtasks.map((sub) =>
            sub.id === subId ? { ...sub, done } : sub
          );
          const doneCount = subtasks.filter((x) => x.done).length;
          const progress = subtasks.length ? doneCount / subtasks.length : t.progress;
          let status = t.status;
          if (progress >= 1) status = "done";
          else if (t.status === "done") status = progress > 0 ? "in_progress" : "todo";
          else if (t.status === "todo" && progress > 0) status = "in_progress";
          return { ...t, subtasks, progress, status };
        }),
      }));
    },
    []
  );

  const breakDownTask = React.useCallback(
    async (taskId: string): Promise<Subtask[]> => {
      const target = seed.tasks.find((t) => t.id === taskId);
      if (!target) return [];
      setBreakingDownId(taskId);
      try {
        const res = await analyzeTaskRemote(
          {
            title: target.title,
            description: target.description,
            category: target.category,
            difficulty: target.difficulty,
            estimateMin: Math.max(45, target.estimateMin),
            deadline: target.deadline,
            importance: target.importance,
          },
          seed.events,
          now,
          getToken
        );
        const generated = (res.subtasks.length > 0
          ? res.subtasks
          : [
              { id: `sub-${Date.now()}-1`, title: `Scope & outline ${target.title}`, done: false, estimateMin: 20 },
              { id: `sub-${Date.now()}-2`, title: `Execute core milestone`, done: false, estimateMin: Math.max(30, Math.round(target.estimateMin * 0.5)) },
              { id: `sub-${Date.now()}-3`, title: `Final QA & delivery`, done: false, estimateMin: 25 },
            ]
        ).map((s, idx) => ({
          ...s,
          id: `${taskId}-ai-${idx}-${Date.now()}`,
        }));
        setSeed((s) => ({
          ...s,
          tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: generated } : t)),
          activity: [
            {
              id: `act-bd-${taskId}-${Date.now()}`,
              kind: "rescheduled" as const,
              text: `AI broke down "${target.title}" into ${generated.length} steps`,
              at: new Date().toISOString(),
            },
            ...s.activity,
          ].slice(0, 30),
        }));
        return generated;
      } finally {
        setBreakingDownId(null);
      }
    },
    [seed.tasks, seed.events, now, getToken]
  );

  const setProgress = React.useCallback((id: string, progress: number) => {
    setSeed((s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === id ? { ...t, progress, status: progress >= 1 ? "done" : t.status } : t
      ),
    }));
  }, []);

  const completeTask = React.useCallback(
    (id: string) => {
      const previous = seedRef.current.tasks.find((t) => t.id === id);
      setSeed((s) => {
        const task = s.tasks.find((t) => t.id === id);
        return {
          ...s,
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: "done", progress: 1 } : t)),
          activity: task
            ? [
                {
                  id: `act-done-${id}-${Date.now()}`,
                  kind: "completed" as const,
                  text: `Completed "${task.title}"`,
                  at: new Date().toISOString(),
                },
                ...s.activity,
              ].slice(0, 30)
            : s.activity,
        };
      });
      if (/^[0-9a-f-]{36}$/i.test(id)) {
        void persistTaskRemote("PATCH", `/tasks/${id}`, { status: "done", progress: 1 });
      }
      if (isSignedIn && settings.tasksConnected && id.startsWith(GTASK_PREFIX)) {
        void mutateGoogleTask("PATCH", { id, status: "done" }, undefined, () => {
          if (!previous) return;
          setSeed((s) => ({
            ...s,
            tasks: s.tasks.map((t) => (t.id === id ? previous : t)),
          }));
        });
      }
    },
    [persistTaskRemote, isSignedIn, settings.tasksConnected, mutateGoogleTask]
  );

  const deleteTask = React.useCallback(
    (id: string) => {
      const previous = seedRef.current.tasks.find((t) => t.id === id);
      setSeed((s) => ({
        ...s,
        tasks: s.tasks.filter((t) => t.id !== id),
      }));
      if (/^[0-9a-f-]{36}$/i.test(id)) {
        void persistTaskRemote("DELETE", `/tasks/${id}`);
      }
      if (isSignedIn && settings.tasksConnected && id.startsWith(GTASK_PREFIX)) {
        void mutateGoogleTask("DELETE", { id }, undefined, () => {
          if (!previous) return;
          setSeed((s) =>
            s.tasks.some((t) => t.id === id) ? s : { ...s, tasks: [previous, ...s.tasks] }
          );
        });
      }
    },
    [persistTaskRemote, isSignedIn, settings.tasksConnected, mutateGoogleTask]
  );

  const toggleHabit = React.useCallback((id: string, day: string) => {
    setSeed((s) => ({
      ...s,
      habits: s.habits.map((h: Habit) =>
        h.id === id
          ? {
              ...h,
              completed: h.completed.includes(day)
                ? h.completed.filter((d) => d !== day)
                : [...h.completed, day],
            }
          : h
      ),
    }));
  }, []);

  const addHabit = React.useCallback(
    (h: Habit) => {
      setSeed((s) => ({ ...s, habits: [h, ...s.habits] }));
      addActivity({
        id: `act-habit-${h.id}`,
        kind: "created",
        text: `Started habit "${h.name}"`,
        at: new Date().toISOString(),
      });
    },
    [addActivity]
  );

  const updateHabit = React.useCallback((id: string, patch: Partial<Habit>) => {
    setSeed((s) => ({
      ...s,
      habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
  }, []);

  const deleteHabit = React.useCallback(
    (id: string) => {
      setSeed((s) => {
        const habit = s.habits.find((h) => h.id === id);
        return {
          ...s,
          habits: s.habits.filter((h) => h.id !== id),
          activity: habit
            ? [
                {
                  id: `act-habit-del-${id}-${Date.now()}`,
                  kind: "created" as const,
                  text: `Removed habit "${habit.name}"`,
                  at: new Date().toISOString(),
                },
                ...s.activity,
              ].slice(0, 30)
            : s.activity,
        };
      });
    },
    []
  );

  const setHabitDone = React.useCallback((id: string, day: string, done: boolean) => {
    setSeed((s) => ({
      ...s,
      habits: s.habits.map((h) => {
        if (h.id !== id) return h;
        const completed = done
          ? Array.from(new Set([...h.completed, day]))
          : h.completed.filter((d) => d !== day);
        return { ...h, completed };
      }),
    }));
  }, []);

  const addGoal = React.useCallback(
    (g: Goal) => {
      setSeed((s) => ({ ...s, goals: [g, ...s.goals] }));
      addActivity({
        id: `act-goal-${g.id}`,
        kind: "created",
        text: `Created goal "${g.title}"`,
        at: new Date().toISOString(),
      });
    },
    [addActivity]
  );

  const updateGoal = React.useCallback((id: string, patch: Partial<Goal>) => {
    setSeed((s) => ({
      ...s,
      goals: s.goals.map((g) => {
        if (g.id !== id) return g;
        const merged = { ...g, ...patch };
        if (patch.milestones && patch.progress === undefined) {
          const milestones = patch.milestones;
          merged.progress = milestones.length
            ? milestones.filter((m) => m.done).length / milestones.length
            : merged.progress;
        }
        return merged;
      }),
    }));
  }, []);

  const deleteGoal = React.useCallback(
    (id: string) => {
      setSeed((s) => {
        const goal = s.goals.find((g) => g.id === id);
        return {
          ...s,
          goals: s.goals.filter((g) => g.id !== id),
          activity: goal
            ? [
                {
                  id: `act-goal-del-${id}-${Date.now()}`,
                  kind: "created" as const,
                  text: `Removed goal "${goal.title}"`,
                  at: new Date().toISOString(),
                },
                ...s.activity,
              ].slice(0, 30)
            : s.activity,
        };
      });
    },
    []
  );

  const toggleMilestone = React.useCallback((goalId: string, milestoneId: string) => {
    setSeed((s) => ({
      ...s,
      goals: s.goals.map((g) => {
        if (g.id !== goalId) return g;
        const milestones = g.milestones.map((m) =>
          m.id === milestoneId ? { ...m, done: !m.done } : m
        );
        const progress = milestones.length
          ? milestones.filter((m) => m.done).length / milestones.length
          : g.progress;
        return { ...g, milestones, progress };
      }),
    }));
  }, []);

  const addEvent = React.useCallback(
    (e: CalendarEvent) => {
      setSeed((s) => ({ ...s, events: [e, ...s.events] }));
      addActivity({
        id: `act-event-${e.id}`,
        kind: "created",
        text: `Added "${e.title}" to calendar`,
        at: new Date().toISOString(),
      });
      if (isSignedIn && settings.calConnected) {
        void mutateGoogleCalendar(
          "POST",
          {
            title: e.title,
            start: e.start,
            end: e.end,
            location: e.location,
          },
          (created) => {
            if (!created) return;
            setSeed((s) => {
              const alreadyExists = s.events.some((item) => item.id === created.id);
              if (alreadyExists) {
                return { ...s, events: s.events.filter((item) => item.id !== e.id) };
              }
              return {
                ...s,
                events: s.events.map((item) =>
                  item.id === e.id ? { ...item, ...created, kind: item.kind } : item
                ),
              };
            });
          },
          () => {
            setSeed((s) => ({ ...s, events: s.events.filter((item) => item.id !== e.id) }));
          }
        );
      }
    },
    [addActivity, isSignedIn, settings.calConnected, mutateGoogleCalendar]
  );

  const updateEvent = React.useCallback(
    (id: string, patch: Partial<CalendarEvent>) => {
      const previous = seedRef.current.events.find((e) => e.id === id);
      setSeed((s) => ({
        ...s,
        events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }));
      setScheduleNonce((n) => n + 1);
      if (
        isSignedIn &&
        settings.calConnected &&
        (patch.title !== undefined ||
          patch.start !== undefined ||
          patch.end !== undefined ||
          patch.location !== undefined)
      ) {
        void mutateGoogleCalendar(
          "PATCH",
          {
            id,
            title: patch.title,
            start: patch.start,
            end: patch.end,
            location: patch.location,
          },
          undefined,
          () => {
            if (!previous) return;
            setSeed((s) => ({
              ...s,
              events: s.events.map((e) => (e.id === id ? previous : e)),
            }));
            setScheduleNonce((n) => n + 1);
          }
        );
      }
    },
    [isSignedIn, settings.calConnected, mutateGoogleCalendar]
  );

  const deleteEvent = React.useCallback(
    (id: string) => {
      const previous = seedRef.current.events.find((e) => e.id === id);
      setSeed((s) => {
        const event = s.events.find((e) => e.id === id);
        return {
          ...s,
          events: s.events.filter((e) => e.id !== id),
          activity: event
            ? [
                {
                  id: `act-event-del-${id}-${Date.now()}`,
                  kind: "rescheduled" as const,
                  text: `Removed "${event.title}" from calendar`,
                  at: new Date().toISOString(),
                },
                ...s.activity,
              ].slice(0, 30)
            : s.activity,
        };
      });
      setScheduleNonce((n) => n + 1);
      if (isSignedIn && settings.calConnected) {
        void mutateGoogleCalendar("DELETE", { id }, undefined, () => {
          if (!previous) return;
          setSeed((s) =>
            s.events.some((e) => e.id === id) ? s : { ...s, events: [previous, ...s.events] }
          );
          setScheduleNonce((n) => n + 1);
        });
      }
    },
    [isSignedIn, settings.calConnected, mutateGoogleCalendar]
  );

  const pushChat = React.useCallback((m: ChatMessage) => {
    setSeed((s) => ({ ...s, chat: [...s.chat, m] }));
  }, []);

  const pinBlock = React.useCallback((b: ScheduleBlock) => {
    setPinnedBlocks((prev) => {
      if (prev.some((p) => p.id === b.id)) return prev;
      return [...prev, { ...b, pinned: true }];
    });
    setScheduleNonce((n) => n + 1);
  }, []);

  const unpinBlock = React.useCallback((id: string) => {
    setPinnedBlocks((prev) => prev.filter((b) => b.id !== id));
    setScheduleNonce((n) => n + 1);
  }, []);

  const clearPinnedBlocks = React.useCallback(() => {
    setPinnedBlocks([]);
    setScheduleNonce((n) => n + 1);
  }, []);

  const updateSettings = React.useCallback((s: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...s }));
    setScheduleNonce((n) => n + 1);
  }, []);

  const regenerate = React.useCallback(() => {
    setScheduleNonce((n) => n + 1);
    setLastPlannedAt(Date.now());
  }, []);

  const schedule = React.useMemo(
    () =>
      generateSchedule({
        tasks: seed.tasks,
        events: seed.events,
        now,
        pinnedBlocks,
        dayStartHour: settings.dayStartHour,
        dayEndHour: settings.dayEndHour,
        maxFocusMin: settings.maxFocusMin,
        breakMin: settings.breakMin,
      }).blocks,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed.tasks, seed.events, now, pinnedBlocks, settings, scheduleNonce]
  );

  const swapScheduleBlocks = React.useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;
      const src = schedule.find((b) => b.id === sourceId);
      const tgt = schedule.find((b) => b.id === targetId);
      if (!src || !tgt || src.kind !== "focus" || tgt.kind !== "focus") return;
      const movedSrc: ScheduleBlock = {
        ...src,
        start: tgt.start,
        end: tgt.end,
        pinned: true,
      };
      const movedTgt: ScheduleBlock = {
        ...tgt,
        start: src.start,
        end: src.end,
        pinned: true,
      };
      setPinnedBlocks((prev) => {
        const filtered = prev.filter((p) => p.id !== src.id && p.id !== tgt.id);
        return [...filtered, movedSrc, movedTgt];
      });
      setScheduleNonce((n) => n + 1);
      addActivity({
        id: `act-swap-${Date.now()}`,
        kind: "rescheduled",
        text: `Swapped "${src.title}" with "${tgt.title}"`,
        at: new Date().toISOString(),
      });
    },
    [schedule, addActivity]
  );

  const autoPlanDay = React.useCallback(async () => {
    setIsPlanning(true);
    try {
      await scheduleRemote(seed.tasks, seed.events, now, getToken);
      setScheduleNonce((n) => n + 1);
      setLastPlannedAt(Date.now());
      addActivity({
        id: `act-plan-${Date.now()}`,
        kind: "rescheduled",
        text: "Auto-planned today's focus schedule by priority & risk",
        at: new Date().toISOString(),
      });
    } finally {
      setIsPlanning(false);
    }
  }, [seed.tasks, seed.events, now, getToken, addActivity]);

  const tasksDerived = React.useMemo<TaskWithIntel[]>(
    () =>
      seed.tasks
        .map((t) => {
          let pr = computePriority(t, { now });
          if (t.manualPriority) {
            pr = {
              ...pr,
              priority: t.manualPriority,
              reason: "Manually overridden by user",
              factors: [{ label: "User Override", weight: 100, detail: "Dragged to this column" }],
            };
          }
          return {
            ...t,
            priorityResult: pr,
            riskResult: computeRisk(t, { now, events: seed.events }),
          };
        })
        .sort((a, b) => b.priorityResult.score - a.priorityResult.score),
    [seed.tasks, seed.events, now]
  );

  React.useEffect(() => {
    if (!mounted || !isSignedIn) return;
    const timer = setTimeout(() => {
      if (settings.calConnected) void syncCalendar();
      if (settings.tasksConnected) void syncGoogleTasks();
    }, 0);
    const interval = setInterval(() => {
      if (settings.calConnected) void syncCalendar();
      if (settings.tasksConnected) void syncGoogleTasks();
    }, 120000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [mounted, isSignedIn, settings.calConnected, settings.tasksConnected, syncCalendar, syncGoogleTasks]);

  const value: StoreValue = {
    ...seed,
    now,
    tasksDerived,
    schedule,
    addTask,
    updateTask,
    toggleSubtask,
    addSubtask,
    setSubtaskDone,
    breakDownTask,
    completeTask,
    setProgress,
    toggleHabit,
    addHabit,
    updateHabit,
    deleteHabit,
    setHabitDone,
    addGoal,
    updateGoal,
    deleteGoal,
    toggleMilestone,
    addEvent,
    updateEvent,
    deleteEvent,
    regenerate,
    pushChat,
    deleteTask,
    pinnedBlocks,
    pinBlock,
    unpinBlock,
    clearPinnedBlocks,
    swapScheduleBlocks,
    autoPlanDay,
    isPlanning,
    breakingDownId,
    lastPlannedAt,
    settings,
    updateSettings,
    resetData,
    loadDemoWorkspace,
    syncCalendar,
    syncGoogleTasks,
  };

  if (!mounted) {
    return <div className="min-h-screen bg-bg" />;
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
