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
  ChatMessage,
  ActivityItem,
  ScheduleBlock,
  TaskWithIntel,
} from "@/lib/types";

export interface AppSettings {
  dayStartHour: number;
  dayEndHour: number;
  maxFocusMin: number;
  breakMin: number;
  planningStyle: "relaxed" | "balanced" | "aggressive";
  categories: string[];
  calConnected?: boolean;
  tasksConnected?: boolean;
  smartReminders: boolean;
  dailyBriefing: boolean;
  weeklyReview: boolean;
  deadlineAlerts: boolean;
  energyAware: boolean;
  autoReschedule: boolean;
}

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
  addGoal: (g: Goal) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  pushChat: (m: ChatMessage) => void;
  deleteTask: (id: string) => void;
  pinBlock: (b: ScheduleBlock) => void;
  unpinBlock: (id: string) => void;
  swapScheduleBlocks: (sourceId: string, targetId: string) => void;
  autoPlanDay: () => Promise<void>;
  regenerate: () => void;
  resetData: () => void;
  loadDemoWorkspace: () => void;
  syncCalendar: () => Promise<boolean>;
  syncGoogleTasks: () => Promise<boolean>;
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

  const syncCalendar = React.useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/api/calendar");
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) return false;
        const errObj = await res.json().catch(() => null);
        throw new Error(errObj?.error ? String(errObj.error) : "Network error");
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
      return true;
    } catch {
      addActivity({
        id: `act-cal-err-${Date.now()}`,
        kind: "missed",
        text: "Calendar sync failed",
        at: new Date().toISOString(),
      });
      return false;
    }
  }, [addActivity]);

  const syncGoogleTasks = React.useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/api/tasks");
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) return false;
        const errObj = await res.json().catch(() => null);
        throw new Error(errObj?.error ? String(errObj.error) : "Network error");
      }
      const data = (await res.json()) as { tasks?: Task[] };
      if (data.tasks) {
        setSeed((s) => {
          const googleTasksMap = new Map<string, Task>(data.tasks!.map((t) => [t.id, t]));
          const updatedPulseTasks = s.tasks
            .filter((t) => !t.id.startsWith("gtask-") || googleTasksMap.has(t.id))
            .map((t) => (t.id.startsWith("gtask-") ? { ...t, ...googleTasksMap.get(t.id) } : t));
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
      return true;
    } catch {
      addActivity({
        id: `act-gtasks-err-${Date.now()}`,
        kind: "missed",
        text: "Tasks sync failed",
        at: new Date().toISOString(),
      });
      return false;
    }
  }, [addActivity]);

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
    },
    [addActivity, persistTaskRemote]
  );

  const updateTask = React.useCallback(
    (id: string, patch: Partial<Task>) => {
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
    },
    [persistTaskRemote]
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
        return {
          ...t,
          subtasks,
          progress,
          status: progress >= 1 ? "done" : t.status === "todo" ? "in_progress" : t.status,
        };
      }),
    }));
  }, []);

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
    },
    [persistTaskRemote]
  );

  const deleteTask = React.useCallback(
    (id: string) => {
      setSeed((s) => ({
        ...s,
        tasks: s.tasks.filter((t) => t.id !== id),
      }));
      if (/^[0-9a-f-]{36}$/i.test(id)) {
        void persistTaskRemote("DELETE", `/tasks/${id}`);
      }
    },
    [persistTaskRemote]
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

  const addHabit = React.useCallback((h: Habit) => {
    setSeed((s) => ({ ...s, habits: [h, ...s.habits] }));
  }, []);

  const addGoal = React.useCallback((g: Goal) => {
    setSeed((s) => ({ ...s, goals: [g, ...s.goals] }));
  }, []);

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
    if (!mounted) return;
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
  }, [mounted, settings.calConnected, settings.tasksConnected, syncCalendar, syncGoogleTasks]);

  const value: StoreValue = {
    ...seed,
    now,
    tasksDerived,
    schedule,
    addTask,
    updateTask,
    toggleSubtask,
    breakDownTask,
    completeTask,
    setProgress,
    toggleHabit,
    addHabit,
    addGoal,
    toggleMilestone,
    regenerate,
    pushChat,
    deleteTask,
    pinnedBlocks,
    pinBlock,
    unpinBlock,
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
