import { NextResponse } from "next/server";
import {
  planFromMessage,
  computePriority,
  computeRisk,
  workRemainingMin,
  type ChatTurn,
  type PlannerInput,
  type PlannerOutput,
} from "@/lib/intelligence";
import type {
  AppSettings,
  CalendarEvent,
  Goal,
  Habit,
  Mutation,
  ScheduleBlock,
  Task,
} from "@/lib/types";
import { dateKey, formatDuration, formatTime } from "@/lib/utils";

const SYSTEM_PROMPT = `You are Pulse Jarvis, the full-control AI Chief of Staff for the Pulse workspace. You can both answer any question AND operate the entire app through tools.

Answer ANY question the user asks, directly and helpfully.
- For questions about their tasks, deadlines, calendar, priorities, goals, habits, schedule, or settings, ground the answer in the provided workspace context and use the computed priority/risk values.
- For general or unrelated questions, answer normally using your own knowledge — do not force the conversation back to planning.
- When the user asks you to do something in Pulse, ACT. Use tools to create, update, reschedule, complete, delete or navigate across tasks, subtasks, calendar events, goals/milestones, habits, settings, pinned focus blocks, integrations, and planner views. Never say you did something unless you called the matching tool. You may call several tools in one turn (including multi-step chains) and then briefly confirm each change.
- Always use the exact entity IDs from the workspace context when calling tools. If a target is ambiguous or missing, ask one concise clarifying question instead of guessing.
- Resolve relative dates (e.g. 'tomorrow', 'next week', 'Friday at 3pm') against the current date/time in the context and output all datetimes as full ISO 8601 strings.
- Use markdown sparingly (bold for names); be clear, direct, and concise. After actions, summarize what changed in one short line (or bullet list for multiple changes).`;

const CATEGORY_ENUM = ["study", "work", "personal", "health", "interview", "project", "finance", "other"];
const DIFFICULTY_ENUM = ["easy", "medium", "hard"];
const STATUS_ENUM = ["todo", "in_progress", "done", "missed"];
const PRIORITY_ENUM = ["critical", "high", "medium", "low"];
const EVENT_KIND_ENUM = ["meeting", "class", "event", "personal"];
const HABIT_CADENCE_ENUM = ["daily", "weekdays", "weekly"];
const HABIT_COLOR_ENUM = ["critical", "high", "medium", "low", "brand"];
const NAV_PATHS = [
  "/dashboard",
  "/tasks",
  "/calendar",
  "/planner",
  "/chat",
  "/habits",
  "/goals",
  "/analytics",
  "/settings",
];

const MILESTONE_SCHEMA = {
  type: "array",
  description: "Full updated milestones list (include existing milestone IDs to preserve them).",
  items: {
    type: "object",
    properties: {
      id: { type: "string" },
      title: { type: "string" },
      done: { type: "boolean" },
      etaWeeks: { type: "integer", minimum: 0 },
    },
    required: ["title"],
  },
};

const SETTINGS_PROPERTIES = {
  dayStartHour: { type: "integer", minimum: 0, maximum: 23 },
  dayEndHour: { type: "integer", minimum: 1, maximum: 24 },
  maxFocusMin: { type: "integer", minimum: 15, maximum: 480 },
  breakMin: { type: "integer", minimum: 0, maximum: 180 },
  planningStyle: { type: "string", enum: ["relaxed", "balanced", "aggressive"] },
  smartReminders: { type: "boolean" },
  dailyBriefing: { type: "boolean" },
  weeklyReview: { type: "boolean" },
  deadlineAlerts: { type: "boolean" },
  energyAware: { type: "boolean" },
  autoReschedule: { type: "boolean" },
};

const TOOLS = [
  {
    type: "function",
    function: {
      name: "create_task",
      description: "Create a new task in Pulse.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short task title." },
          description: { type: "string" },
          category: { type: "string", enum: CATEGORY_ENUM },
          difficulty: { type: "string", enum: DIFFICULTY_ENUM },
          estimateMin: { type: "integer", minimum: 5, description: "Estimated minutes to complete." },
          deadline: { type: "string", description: "ISO 8601 deadline datetime." },
          importance: { type: "integer", minimum: 1, maximum: 5 },
          preferredWindow: { type: "string", enum: ["morning", "afternoon", "evening"] },
        },
        required: ["title", "deadline"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task",
      description:
        "Update any fields of an existing task (rename, change deadline, priority, status, progress, category, estimate).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Exact task id from context." },
          title: { type: "string" },
          description: { type: "string" },
          category: { type: "string", enum: CATEGORY_ENUM },
          difficulty: { type: "string", enum: DIFFICULTY_ENUM },
          estimateMin: { type: "integer", minimum: 5 },
          deadline: { type: "string", description: "ISO 8601 deadline datetime." },
          importance: { type: "integer", minimum: 1, maximum: 5 },
          status: { type: "string", enum: STATUS_ENUM },
          progress: { type: "number", minimum: 0, maximum: 1 },
          manualPriority: { type: "string", enum: PRIORITY_ENUM },
          preferredWindow: { type: "string", enum: ["morning", "afternoon", "evening"] },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_task",
      description: "Delete a task permanently. Call once per task when deleting several.",
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: "Task id to delete." } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_event",
      description: "Create a calendar event (meeting, class, appointment, personal block).",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          start: { type: "string", description: "ISO 8601 start datetime." },
          end: { type: "string", description: "ISO 8601 end datetime." },
          kind: { type: "string", enum: EVENT_KIND_ENUM },
          location: { type: "string" },
        },
        required: ["title", "start", "end"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_event",
      description: "Update or reschedule an existing calendar event.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Exact event id from context." },
          title: { type: "string" },
          start: { type: "string", description: "ISO 8601 start datetime." },
          end: { type: "string", description: "ISO 8601 end datetime." },
          kind: { type: "string", enum: EVENT_KIND_ENUM },
          location: { type: "string" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_event",
      description: "Cancel/delete a calendar event.",
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: "Event id to delete." } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_goal",
      description: "Create a new goal with optional milestones.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          targetDate: { type: "string", description: "ISO 8601 target date." },
          progress: { type: "number", minimum: 0, maximum: 1 },
          category: { type: "string", enum: CATEGORY_ENUM },
          milestones: MILESTONE_SCHEMA,
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_goal",
      description:
        "Update a goal (rename, description, target date, progress, or full milestones array to add/edit/complete milestones).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Exact goal id from context." },
          title: { type: "string" },
          description: { type: "string" },
          targetDate: { type: "string" },
          progress: { type: "number", minimum: 0, maximum: 1 },
          category: { type: "string", enum: CATEGORY_ENUM },
          milestones: MILESTONE_SCHEMA,
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_goal",
      description: "Delete a goal.",
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: "Goal id to delete." } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "toggle_milestone",
      description: "Toggle a goal milestone done/undone.",
      parameters: {
        type: "object",
        properties: {
          goalId: { type: "string", description: "Goal id." },
          milestoneId: { type: "string", description: "Milestone id." },
        },
        required: ["goalId", "milestoneId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_habit",
      description: "Create a new habit to track.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          icon: { type: "string", description: "Lucide icon name (e.g. Code2, BookOpen, Dumbbell, Brain)." },
          cadence: { type: "string", enum: HABIT_CADENCE_ENUM },
          targetPerWeek: { type: "integer", minimum: 1, maximum: 14 },
          color: { type: "string", enum: HABIT_COLOR_ENUM },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_habit",
      description: "Update a habit's name, icon, cadence, target frequency, or color.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Exact habit id from context." },
          name: { type: "string" },
          icon: { type: "string" },
          cadence: { type: "string", enum: HABIT_CADENCE_ENUM },
          targetPerWeek: { type: "integer", minimum: 1, maximum: 14 },
          color: { type: "string", enum: HABIT_COLOR_ENUM },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_habit",
      description: "Delete a habit.",
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: "Habit id to delete." } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_habit_done",
      description: "Mark a habit done or undone for a day (defaults to today).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Habit id." },
          date: { type: "string", description: "YYYY-MM-DD date; defaults to today." },
          done: { type: "boolean", description: "true to mark done, false to undo." },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_subtask",
      description: "Add a subtask to an existing task.",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "Task id." },
          title: { type: "string" },
          estimateMin: { type: "integer", minimum: 5 },
        },
        required: ["taskId", "title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "toggle_subtask",
      description: "Toggle a subtask done/undone.",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "Task id." },
          subtaskId: { type: "string", description: "Subtask id." },
          done: { type: "boolean", description: "Optional desired state; omit to toggle." },
        },
        required: ["taskId", "subtaskId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_settings",
      description:
        "Change Pulse workspace settings: work hours, focus/break lengths, planning style, and automation flags.",
      parameters: { type: "object", properties: SETTINGS_PROPERTIES },
    },
  },
  {
    type: "function",
    function: {
      name: "navigate",
      description: "Open a view/page in Pulse for the user.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", enum: NAV_PATHS } },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "pin_block",
      description: "Pin a focus block on the planner schedule (protects it from auto-rescheduling).",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          taskId: { type: "string", description: "Optional task id this block works on." },
          start: { type: "string", description: "ISO 8601 start datetime." },
          end: { type: "string", description: "ISO 8601 end datetime." },
        },
        required: ["start", "end"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "unpin_block",
      description: "Unpin a pinned schedule block by id (or set all=true to clear all pins).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Pinned block id from context." },
          all: { type: "boolean" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "plan_day",
      description: "Rebuild/re-optimize the day's focus schedule around tasks, deadlines, events, and settings.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "plan_week",
      description: "Rebuild/optimize the week's plan and apply the refreshed schedule.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "sync_integration",
      description: "Sync Google Calendar or Google Tasks into Pulse.",
      parameters: {
        type: "object",
        properties: { target: { type: "string", enum: ["calendar", "tasks"] } },
        required: ["target"],
      },
    },
  },
];

interface ToolCall {
  id: string;
  type?: string;
  function: { name: string; arguments?: string };
}

interface ModelMessage {
  role: string;
  content?: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

interface ApiMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

interface CompletionResponse {
  choices?: Array<{ message?: ModelMessage }>;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function formatDateShort(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function formatDateForContext(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

function buildContext(input: PlannerInput, now: Date): string {
  const tasks = input.tasks ?? [];
  const events = input.events ?? [];
  const lines: string[] = [
    `The current date and time is ${now.toISOString()} (local: ${now.toString()}). Resolve all relative dates against this, and output deadlines as full ISO 8601 datetimes.`,
  ];

  const sortedTasks = [...tasks].sort((a, b) => {
    const aOpen = a.status !== "done" && a.status !== "missed" ? 0 : 1;
    const bOpen = b.status !== "done" && b.status !== "missed" ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
  });
  const taskLines = sortedTasks.slice(0, 30).map((t) => {
    const p = computePriority(t, { now });
    const r = computeRisk(t, { now, events });
    const pct = Math.round(Math.max(0, Math.min(1, t.progress || 0)) * 100);
    const rem = formatDuration(workRemainingMin(t));
    const subtasks = t.subtasks ?? [];
    let sub = "";
    if (subtasks.length) {
      const bits = subtasks
        .slice(0, 5)
        .map((s) => `[${s.id}] ${s.title}${s.done ? " ✓" : ""}`)
        .join(", ");
      const more = subtasks.length > 5 ? `, +${subtasks.length - 5} more` : "";
      sub = ` · subtasks ${subtasks.filter((s) => s.done).length}/${subtasks.length} (${bits}${more})`;
    }
    const desc = t.description ? ` · "${truncate(t.description, 140)}"` : "";
    return (
      `- [${t.id}] ${t.title} · status ${t.status} · ${pct}% done · ${p.priority} priority (${p.score}/100) · ` +
      `${r.risk}% miss risk (${r.level}) · due ${t.deadline} · ~${rem} work left · ${t.category}/${t.difficulty}${sub}${desc}`
    );
  });
  lines.push(
    taskLines.length ? `\nTasks (${tasks.length} total):\n${taskLines.join("\n")}` : "\nNo tasks yet."
  );

  const upcomingEvents = [...events]
    .filter((e) => new Date(e.end).getTime() >= now.getTime() - 12 * 3_600_000)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    .slice(0, 16);
  if (upcomingEvents.length) {
    const eventLines = upcomingEvents.map((e) => {
      const loc = e.location ? ` · at ${e.location}` : "";
      return `- [${e.id}] ${e.title} · ${formatDateShort(e.start)}, ${formatTime(e.start)}–${formatTime(e.end)}${loc} · ${e.kind}`;
    });
    lines.push(`\nCalendar events:\n${eventLines.join("\n")}`);
  } else {
    lines.push("\nCalendar: no upcoming events.");
  }

  const goals = input.goals ?? [];
  if (goals.length) {
    const goalLines = goals.slice(0, 10).map((g) => {
      const pct = Math.round(Math.max(0, Math.min(1, g.progress || 0)) * 100);
      const milestones = g.milestones ?? [];
      const done = milestones.filter((m) => m.done).length;
      const next = milestones.find((m) => !m.done);
      const target = g.targetDate ? ` · target ${formatDateForContext(g.targetDate)}` : "";
      const nextPart = next ? ` · next: ${next.title}` : "";
      const msBits = milestones
        .slice(0, 10)
        .map((m) => `[${m.id || "?"}] ${m.title} (${m.done ? "done" : "open"})`)
        .join(", ");
      const msPart = msBits ? ` · milestones: ${msBits}` : "";
      return `- [${g.id}] ${g.title} · ${pct}% complete · milestones ${done}/${milestones.length}${nextPart}${target}${msPart}`;
    });
    lines.push(`\nGoals:\n${goalLines.join("\n")}`);
  }

  const habits = input.habits ?? [];
  const todayKey = dateKey(now);
  if (habits.length) {
    const recentStart = dateKey(new Date(now.getTime() - 6 * 86_400_000));
    const habitLines = habits.slice(0, 12).map((h) => {
      const completed = h.completed ?? [];
      const doneToday = completed.includes(todayKey);
      const recent = completed.filter((d) => d >= recentStart && d <= todayKey).length;
      return `- [${h.id}] ${h.name} · ${doneToday ? "done today" : "not done today"} · ${recent}/7 days · target ${h.targetPerWeek ?? 7}/week · ${h.cadence}`;
    });
    lines.push(`\nHabits:\n${habitLines.join("\n")}`);
  }

  const pinnedBlocks = input.pinnedBlocks ?? [];
  if (pinnedBlocks.length) {
    const blockLines = pinnedBlocks.slice(0, 20).map((b) => {
      const taskPart = b.taskId ? ` · taskId ${b.taskId}` : "";
      return `- [${b.id}] ${b.title} · ${new Date(b.start).toISOString()}–${new Date(b.end).toISOString()}${taskPart}`;
    });
    lines.push(`\nPinned focus blocks (protected from auto-scheduling):\n${blockLines.join("\n")}`);
  } else {
    lines.push("\nPinned focus blocks: none.");
  }

  const cfg: Partial<AppSettings> = input.settings ?? {};
  const settingLines = [
    `- Work hours: ${cfg.dayStartHour ?? 8}:00–${cfg.dayEndHour ?? 22}:00`,
    `- Max focus block: ${cfg.maxFocusMin ?? 90} min · Break: ${cfg.breakMin ?? 15} min`,
  ];
  if (cfg.planningStyle) settingLines.push(`- Planning style: ${cfg.planningStyle}`);
  if (Array.isArray(cfg.categories) && cfg.categories.length) {
    settingLines.push(`- Categories: ${cfg.categories.join(", ")}`);
  }
  const toggleLabels: [string, string][] = [
    ["smartReminders", "Smart reminders"],
    ["dailyBriefing", "Daily briefing"],
    ["weeklyReview", "Weekly review"],
    ["deadlineAlerts", "Deadline alerts"],
    ["energyAware", "Energy-aware scheduling"],
    ["autoReschedule", "Auto-reschedule"],
    ["calConnected", "Google Calendar connected"],
    ["tasksConnected", "Google Tasks connected"],
  ];
  const settingsRecord = cfg as Record<string, unknown>;
  for (const [key, label] of toggleLabels) {
    const val = settingsRecord[key];
    if (typeof val === "boolean") settingLines.push(`- ${label}: ${val ? "on" : "off"}`);
  }
  lines.push(`\nWorkspace settings:\n${settingLines.join("\n")}`);

  const productivity = input.productivity ?? [];
  if (productivity.length) {
    const recent = productivity.slice(-7);
    const avg = Math.round(recent.reduce((s, d) => s + d.score, 0) / recent.length);
    lines.push(`\nProductivity (last ${recent.length} days): average score ${avg}/100.`);
  }

  return lines.join("\n");
}

function cleanHistory(history: PlannerInput["history"]): ChatTurn[] {
  if (!Array.isArray(history)) return [];
  return history
    .filter(
      (m): m is ChatTurn =>
        Boolean(m) &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    )
    .slice(-12)
    .map((m) => ({ role: m.role, content: truncate(m.content.trim(), 4000) }));
}

function cleanArgs(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args)) {
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

function toolCallToMutation(name: string, args: Record<string, unknown>): Mutation | null {
  const raw: Record<string, unknown> = { ...args };

  if (name === "create_task") {
    const task = cleanArgs(raw);
    if (typeof task.title !== "string" || !task.title || typeof task.deadline !== "string" || !task.deadline) {
      return null;
    }
    return {
      type: "create",
      task: task as Partial<Task> & { title: string; deadline: string },
    };
  }
  if (name === "update_task") {
    const id = raw.id;
    delete raw.id;
    const updates = cleanArgs(raw);
    if (typeof id !== "string" || !id || !Object.keys(updates).length) return null;
    return { type: "update", id, updates: updates as Partial<Task> };
  }
  if (name === "delete_task") {
    return typeof raw.id === "string" && raw.id ? { type: "delete", id: raw.id } : null;
  }

  if (name === "create_event") {
    const event = cleanArgs(raw);
    if (
      typeof event.title !== "string" ||
      !event.title ||
      typeof event.start !== "string" ||
      !event.start ||
      typeof event.end !== "string" ||
      !event.end
    ) {
      return null;
    }
    return {
      type: "create_event",
      event: event as Partial<CalendarEvent> & { title: string; start: string; end: string },
    };
  }
  if (name === "update_event") {
    const id = raw.id;
    delete raw.id;
    const updates = cleanArgs(raw);
    if (typeof id !== "string" || !id || !Object.keys(updates).length) return null;
    return { type: "update_event", id, updates: updates as Partial<CalendarEvent> };
  }
  if (name === "delete_event") {
    return typeof raw.id === "string" && raw.id ? { type: "delete_event", id: raw.id } : null;
  }

  if (name === "create_goal") {
    const goal = cleanArgs(raw);
    if (typeof goal.title !== "string" || !goal.title) return null;
    return { type: "create_goal", goal: goal as Partial<Goal> & { title: string } };
  }
  if (name === "update_goal") {
    const id = raw.id;
    delete raw.id;
    const updates = cleanArgs(raw);
    if (typeof id !== "string" || !id || !Object.keys(updates).length) return null;
    return { type: "update_goal", id, updates: updates as Partial<Goal> };
  }
  if (name === "delete_goal") {
    return typeof raw.id === "string" && raw.id ? { type: "delete_goal", id: raw.id } : null;
  }
  if (name === "toggle_milestone") {
    const goalId = raw.goalId;
    const milestoneId = raw.milestoneId;
    if (typeof goalId !== "string" || !goalId || typeof milestoneId !== "string" || !milestoneId) {
      return null;
    }
    return { type: "toggle_milestone", goalId, milestoneId };
  }

  if (name === "create_habit") {
    const habit = cleanArgs(raw);
    if (typeof habit.name !== "string" || !habit.name) return null;
    return { type: "create_habit", habit: habit as Partial<Habit> & { name: string } };
  }
  if (name === "update_habit") {
    const id = raw.id;
    delete raw.id;
    const updates = cleanArgs(raw);
    if (typeof id !== "string" || !id || !Object.keys(updates).length) return null;
    return { type: "update_habit", id, updates: updates as Partial<Habit> };
  }
  if (name === "delete_habit") {
    return typeof raw.id === "string" && raw.id ? { type: "delete_habit", id: raw.id } : null;
  }
  if (name === "set_habit_done") {
    if (typeof raw.id !== "string" || !raw.id) return null;
    const mutation: Mutation = {
      type: "set_habit_done",
      id: raw.id,
      done: raw.done === undefined ? true : Boolean(raw.done),
    };
    if (typeof raw.date === "string" && raw.date) mutation.date = raw.date;
    return mutation;
  }

  if (name === "add_subtask") {
    const taskId = raw.taskId;
    const title = raw.title;
    if (typeof taskId !== "string" || !taskId || typeof title !== "string" || !title) return null;
    const mutation: Mutation = { type: "add_subtask", taskId, title };
    if (typeof raw.estimateMin === "number") mutation.estimateMin = raw.estimateMin;
    return mutation;
  }
  if (name === "toggle_subtask") {
    const taskId = raw.taskId;
    const subtaskId = raw.subtaskId;
    if (typeof taskId !== "string" || !taskId || typeof subtaskId !== "string" || !subtaskId) {
      return null;
    }
    const mutation: Mutation = { type: "toggle_subtask", taskId, subtaskId };
    if (typeof raw.done === "boolean") mutation.done = raw.done;
    return mutation;
  }

  if (name === "update_settings") {
    const updates = cleanArgs(raw);
    if (!Object.keys(updates).length) return null;
    return { type: "update_settings", updates: updates as Partial<AppSettings> };
  }
  if (name === "navigate") {
    if (typeof raw.path !== "string" || !NAV_PATHS.includes(raw.path)) return null;
    return { type: "navigate", path: raw.path };
  }

  if (name === "pin_block") {
    const start = raw.start;
    const end = raw.end;
    if (typeof start !== "string" || !start || typeof end !== "string" || !end) return null;
    const block: Partial<ScheduleBlock> & { start: string; end: string } = {
      title: typeof raw.title === "string" && raw.title ? raw.title : "Focus block",
      kind: "focus",
      start,
      end,
      pinned: true,
    };
    if (typeof raw.taskId === "string" && raw.taskId) block.taskId = raw.taskId;
    return { type: "pin_block", block };
  }
  if (name === "unpin_block") {
    if (raw.all) return { type: "unpin_block", all: true };
    if (typeof raw.id === "string" && raw.id) return { type: "unpin_block", id: raw.id };
    return null;
  }

  if (name === "plan_day" || name === "plan_week") {
    return { type: name };
  }
  if (name === "sync_integration") {
    if (raw.target !== "calendar" && raw.target !== "tasks") return null;
    return { type: "sync_integration", target: raw.target };
  }
  return null;
}

async function callModel(
  apiKey: string,
  baseUrl: string,
  body: Record<string, unknown>
): Promise<ModelMessage | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://pulse.app",
        "X-Title": "Pulse",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as CompletionResponse;
    return data.choices?.[0]?.message ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  let raw: Partial<PlannerInput> | null = null;
  try {
    raw = (await req.json()) as Partial<PlannerInput>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawNow: unknown = raw?.now;
  const parsedNow =
    rawNow instanceof Date
      ? rawNow
      : typeof rawNow === "string" || typeof rawNow === "number"
        ? new Date(rawNow)
        : new Date();
  const now = Number.isNaN(parsedNow.getTime()) ? new Date() : parsedNow;
  const history = cleanHistory(raw?.history);

  const input: PlannerInput = {
    message: typeof raw?.message === "string" ? raw.message : "",
    tasks: Array.isArray(raw?.tasks) ? raw.tasks : [],
    events: Array.isArray(raw?.events) ? raw.events : [],
    now,
    history,
    goals: Array.isArray(raw?.goals) ? raw.goals : [],
    habits: Array.isArray(raw?.habits) ? raw.habits : [],
    productivity: Array.isArray(raw?.productivity) ? raw.productivity : [],
    settings:
      raw?.settings && typeof raw.settings === "object" && !Array.isArray(raw.settings)
        ? (raw.settings as Partial<AppSettings>)
        : undefined,
    pinnedBlocks: Array.isArray(raw?.pinnedBlocks) ? raw.pinnedBlocks : [],
  };

  const local = planFromMessage(input);
  if (!input.message.trim()) {
    return NextResponse.json(local);
  }

  const openrouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const apiKey = openrouterKey || openaiKey;
  if (!apiKey) {
    return NextResponse.json(local);
  }

  const baseUrl =
    process.env.LLM_BASE_URL?.trim().replace(/\/$/, "") ||
    (openrouterKey ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1");
  const model =
    process.env.OPENROUTER_MODEL?.trim() ||
    process.env.LLM_MODEL?.trim() ||
    "openai/gpt-4o-mini";
  const context = buildContext(input, now);
  const messages: ApiMessage[] = [
    { role: "system", content: `${SYSTEM_PROMPT}\n\nWorkspace context:\n${context}` },
    ...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    { role: "user", content: input.message },
  ];

  const convo: ApiMessage[] = [...messages];
  const mutations: Mutation[] = [];
  let lastText = "";
  let modelResponded = false;
  const maxRounds = 4;

  for (let round = 0; round < maxRounds; round++) {
    const message = await callModel(apiKey, baseUrl, {
      model,
      messages: convo,
      tools: TOOLS,
      tool_choice: "auto",
      temperature: 0.4,
      max_tokens: round === 0 ? 500 : 350,
    });
    if (!message) break;
    modelResponded = true;

    const text = typeof message.content === "string" ? message.content.trim() : "";
    if (text) lastText = text;
    const toolCalls = message.tool_calls ?? [];
    if (!toolCalls.length) break;

    convo.push({
      role: "assistant",
      content: message.content ?? null,
      tool_calls: toolCalls,
    });
    for (const tc of toolCalls) {
      let args: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(tc.function.arguments ?? "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          args = parsed as Record<string, unknown>;
        }
      } catch {
        args = {};
      }
      const mutation = toolCallToMutation(tc.function.name, args);
      if (mutation) mutations.push(mutation);
      convo.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(
          mutation
            ? { ok: true, applied: mutation }
            : { ok: false, error: "Invalid or unsupported arguments" }
        ),
      });
    }
  }

  if (!modelResponded || (!lastText && !mutations.length)) {
    return NextResponse.json(local);
  }

  const reply =
    lastText || (mutations.length ? "Done — I've applied those changes." : local.reply);

  return NextResponse.json({
    ...local,
    reply,
    mutations,
  } satisfies PlannerOutput);
}
