import type {
  Task,
  CalendarEvent,
  ScheduleBlock,
  Mutation,
  Goal,
  Habit,
  ProductivityDay,
  AppSettings,
} from "@/lib/types";
import { computePriority, workRemainingMin } from "./priority";
import { computeRisk } from "./risk";
import { generateSchedule, generateRange } from "./scheduler";
import {
  computeProductivityScore,
  detectOverload,
  generateBriefing,
} from "./insights";
import {
  clamp,
  dateKey,
  formatDuration,
  formatTime,
  hoursUntil,
} from "@/lib/utils";
import { handleAction } from "./actions";

/**
 * Pulse's conversation brain.
 *
 * The backend/Next LLM route answers arbitrary questions when an API key is
 * configured. This local engine mirrors that behaviour offline: it understands
 * planning intents, looks up specific tasks/events/goals/habits, answers
 * deadline/calendar/productivity questions, and can still hold a helpful
 * general conversation around the workspace instead of forcing every message
 * into a fixed set of canned plans.
 */

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface PlannerInput {
  message: string;
  tasks: Task[];
  events: CalendarEvent[];
  now?: Date;
  /** Prior conversation turns (used by the LLM; also keeps follow-ups natural). */
  history?: ChatTurn[];
  goals?: Goal[];
  habits?: Habit[];
  productivity?: ProductivityDay[];
  settings?: Partial<AppSettings>;
  pinnedBlocks?: ScheduleBlock[];
}

export interface PlannerOutput {
  reply: string;
  schedule?: ScheduleBlock[];
  chips?: string[];
  /** Task mutations from GPT tool calling (remote backend only). */
  mutations?: Mutation[];
}

const DAY_MS = 86_400_000;

const STOP_WORDS = new Set([
  "what", "whats", "what's", "when", "where", "why", "how", "who", "which",
  "is", "are", "was", "were", "the", "a", "an", "my", "me", "i", "to", "of",
  "for", "on", "in", "at", "do", "does", "did", "can", "could", "should",
  "would", "will", "about", "tell", "show", "list", "give", "status",
  "progress", "deadline", "deadlines", "due", "task", "tasks", "todo",
  "to-do", "left", "much", "many", "long", "remaining", "it", "this", "that",
  "these", "those", "and", "or", "with", "from", "by", "have", "has", "done",
  "completed", "open", "overdue", "today", "tomorrow", "week", "now", "next",
  "meeting", "meetings", "event", "events", "calendar", "goal", "goals",
  "habit", "habits", "plan", "schedule", "risk", "priority", "urgent",
  "most", "please", "help", "work", "need", "want", "know", "any", "there",
  "study", "personal", "health", "interview", "project", "finance", "category",
]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function ranked(tasks: Task[], now: Date) {
  return tasks
    .filter((t) => t.status !== "done" && t.status !== "missed")
    .map((t) => ({ t, p: computePriority(t, { now }) }))
    .sort((a, b) => b.p.score - a.p.score);
}

function isPlanningCommand(m: string): boolean {
  if (!/\b(plan|schedule|organi[sz]e|reschedul\w*|block out|map out|re-?plan)\b/.test(m)) {
    return false;
  }
  if (
    /^(what|what's|whats|show|tell|list|how|why|when|who|which|is|are|do|does|did)\b/.test(m) &&
    !/^(can|could|would|will)\s+you\b/.test(m)
  ) {
    return false;
  }
  return true;
}

function isDayOverviewQuery(m: string): boolean {
  return (
    /^(show( me)?|give me|walk me through|what('s| is)|what does)\b.*\b(my|the)?\s*(day|schedule|timeline)\b/.test(
      m
    ) && !/summar\w*|brief\w*|overview|how am i doing|productivity/.test(m)
  );
}

function greetingOrHelp(
  m: string,
  now: Date,
  hasWorkspace: boolean
): PlannerOutput | null {
  const baseChips = [
    "What's due today?",
    "Plan my week",
    "What should I work on now?",
    "Summarize my priorities",
  ];
  if (
    /^(hi|hello|hey|yo|sup|good (morning|afternoon|evening))\b/.test(m) &&
    words(m).length <= 6
  ) {
    const hour = now.getHours();
    const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
    return {
      reply:
        `Good ${part}! I'm Pulse — ask me anything about your tasks, deadlines, calendar, goals, habits, or schedule${hasWorkspace ? "" : " (once you add some tasks)"}, or ask a general question. What can I help with?`,
      chips: baseChips,
    };
  }
  if (/^(help|what can you do|how can you help|who are you|what are you)\b/.test(m)) {
    return {
      reply:
        "I'm Pulse Jarvis, your AI Chief of Staff. Ask me anything or tell me what to do in plain language — for example:\n\n" +
        "- **Your workspace:** \"What's due tomorrow?\", \"When is my interview?\", \"What's on my calendar?\", \"How many tasks are open?\", \"What are my goals?\", \"How am I doing?\"\n" +
        "- **Control Pulse:** \"Add a task to prep my interview tomorrow at 5pm\", \"Mark Prepare interview done\", \"Reschedule Standup to 9:30am\", \"Start a daily habit to read\", \"Set goal Launch product progress to 80%\", \"Pin a focus block tomorrow from 3pm to 5pm\", \"Set my work hours to 9am to 6pm\", \"Open my calendar\"\n" +
        "- **Planning:** \"Plan my day\", \"Plan my week\", \"What should I work on right now?\", \"Am I going to miss any deadlines?\"\n" +
        "- **General questions:** I can answer those too when an LLM key is configured; in offline mode I can still do quick calculations and date/time questions.",
      chips: baseChips,
    };
  }
  if (/^(thanks|thank you|thx)\b/.test(m)) {
    return {
      reply: "You're welcome. Want me to look at your next deadline or reshape your day?",
      chips: ["What's next?", "Plan my day", "Show risks"],
    };
  }
  return null;
}

function dueText(iso: string, now: Date): string {
  const h = hoursUntil(iso, now);
  const stamp = `${formatDateShort(iso)} at ${formatTime(iso)}`;
  if (h < 0) {
    const over = Math.abs(h);
    return `${stamp} (${over < 24 ? `${Math.round(over)}h overdue` : `${Math.round(over / 24)}d overdue`})`;
  }
  if (h < 24) return `${stamp} (in ${Math.max(0, Math.round(h))}h)`;
  return `${stamp} (in ${Math.round(h / 24)}d)`;
}

function formatDateShort(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function statusLabel(status: Task["status"]): string {
  return status === "in_progress" ? "in progress" : status;
}

function findMentionedTask(message: string, tasks: Task[]): Task | null {
  const m = message.toLowerCase();
  const exact = tasks
    .filter((t) => t.title.length >= 4 && m.includes(t.title.toLowerCase()))
    .sort((a, b) => b.title.length - a.title.length)[0];
  if (exact) return exact;

  const qTokens = words(message).filter(
    (w) => w.length >= 3 && !STOP_WORDS.has(w)
  );
  if (!qTokens.length) return null;

  let best: { task: Task; score: number } | null = null;
  for (const t of tasks) {
    const tTokens = words(t.title).filter((w) => !STOP_WORDS.has(w));
    if (!tTokens.length) continue;
    let score = 0;
    for (const q of qTokens) {
      if (tTokens.some((tt) => tt === q || (q.length >= 4 && tt.startsWith(q)))) {
        score += 1;
      }
    }
    if (score === 0) continue;
    // Require a reasonably distinctive match for multi-word queries.
    if (score >= 1 && (!best || score > best.score)) best = { task: t, score };
  }
  return best && best.score >= 1 ? best.task : null;
}

function findTaskFromHistory(history: ChatTurn[] | undefined, tasks: Task[]): Task | null {
  if (!history?.length) return null;
  for (let i = history.length - 1; i >= 0; i--) {
    const content = history[i].content.toLowerCase();
    const exact = tasks
      .filter((t) => t.title.length >= 4 && content.includes(t.title.toLowerCase()))
      .sort((a, b) => b.title.length - a.title.length)[0];
    if (exact) return exact;
  }
  return null;
}

function answerTask(
  task: Task,
  m: string,
  now: Date,
  events: CalendarEvent[]
): PlannerOutput {
  const p = computePriority(task, { now });
  const r = computeRisk(task, { now, events });
  const remaining = workRemainingMin(task);
  const pct = Math.round(clamp(task.progress) * 100);
  const when = dueText(task.deadline, now);
  const status = statusLabel(task.status);
  const isDone = task.status === "done";

  let reply: string;
  let chips: string[];

  if (/\b(subtask|subtasks|steps|breakdown|break down)\b/.test(m)) {
    const subtasks = task.subtasks ?? [];
    if (!subtasks.length) {
      reply = `**${task.title}** doesn't have any subtasks yet. Open the task and use **Break down** to generate a step-by-step plan.`;
    } else {
      const lines = subtasks
        .map((s) => `- ${s.done ? "✓" : "○"} ${s.title}${s.estimateMin ? ` (${formatDuration(s.estimateMin)})` : ""}`)
        .join("\n");
      reply = `**${task.title}** has ${subtasks.filter((s) => s.done).length}/${subtasks.length} subtasks done:\n\n${lines}`;
    }
    chips = ["What's its status?", "When is it due?", "Show risks"];
  } else if (/\b(when|deadline|due|how long|time left)\b/.test(m)) {
    reply = `**${task.title}** is due **${when}**. It's ${isDone ? "already completed" : `${status} at ${pct}%`}, and the priority engine rates it **${p.priority}** (${p.score}/100).\n\n${r.message}`;
    chips = ["What should I do now?", "What's at risk?", "Plan my day"];
  } else if (/\b(status|progress|how much|left|remaining|unfinished|completed)\b/.test(m)) {
    reply = isDone
      ? `**${task.title}** is **completed** (100%). ${r.message}`
      : `**${task.title}** is **${status}** at **${pct}%** — about ${formatDuration(remaining)} of work remains. It's due ${when} and is **${p.priority}** priority.\n\n${r.message}`;
    chips = ["When is it due?", "What's at risk?", "What should I do now?"];
  } else if (/\b(why|priority|critical|urgent|important)\b/.test(m)) {
    reply = `**${task.title}** is **${p.priority} priority** (${p.score}/100). ${p.reason}\n\n${r.message}`;
    chips = ["What's most urgent?", "Show all risks", "Plan my day"];
  } else if (/\b(risks?|miss|late|behind|slip)\b/.test(m)) {
    reply = `**${task.title}** has a **${r.risk}% miss risk** (${r.level}). ${r.message} ${r.recommendation}`;
    chips = ["What should I do now?", "Plan my day", "Show all risks"];
  } else {
    const desc = task.description ? `\n\n${task.description}` : "";
    reply = `**${task.title}** — ${task.category} · ${task.difficulty}${desc}\n\nDue **${when}** · ${isDone ? "completed" : `${status} (${pct}%)`} · about ${formatDuration(remaining)} left · **${p.priority} priority** (${p.score}/100).\n\n${r.message}`;
    chips = ["When is it due?", "What should I do now?", "Show my other tasks"];
  }
  return { reply, chips };
}

function taskLine(task: Task, now: Date, events: CalendarEvent[]): string {
  if (task.status === "done") {
    return `- **${task.title}** — completed (was due ${formatDateShort(task.deadline)} at ${formatTime(task.deadline)})`;
  }
  if (task.status === "missed") {
    return `- **${task.title}** — missed (was due ${formatDateShort(task.deadline)} at ${formatTime(task.deadline)})`;
  }
  const p = computePriority(task, { now });
  const r = computeRisk(task, { now, events });
  const pct = Math.round(clamp(task.progress) * 100);
  return `- **${task.title}** — due ${dueText(task.deadline, now)} · ${p.priority} priority · ${r.risk}% miss risk${pct > 0 ? ` · ${pct}% done` : ""}`;
}

function detectTimeFilter(m: string): "overdue" | "today" | "tomorrow" | "week" | "upcoming" | null {
  if (/\b(overdue|past due|late)\b/.test(m)) return "overdue";
  if (/\btomorrow\b/.test(m)) return "tomorrow";
  if (/\btoday\b/.test(m)) return "today";
  if (/\b(this week|next week|next 7 days|within 7 days|7 days|weekly)\b/.test(m) || /\bweek\b/.test(m)) {
    return "week";
  }
  if (/\b(upcoming|future)\b/.test(m)) return "upcoming";
  return null;
}

function detectCategory(m: string): string | null {
  for (const cat of ["study", "personal", "health", "interview", "project", "finance"]) {
    if (new RegExp(`\\b${cat}\\b`).test(m)) return cat;
  }
  if (/\bwork (tasks?|items?|deadlines?|stuff)\b/.test(m)) return "work";
  return null;
}

function answerTaskQuery(
  m: string,
  tasks: Task[],
  events: CalendarEvent[],
  now: Date
): PlannerOutput | null {
  const taskKeywords =
    /\b(task|tasks|todo|to-do|due|deadline|deadlines|overdue|completed|done|finished|in[ -]?progress|pending|open|unfinished|missed|how many|count|number of)\b/.test(
      m
    ) || /\b(show|list|what|which|do i have|any)\b.*\b(left|remaining|on my plate)\b/.test(m);
  const timeFilter = detectTimeFilter(m);
  const category = detectCategory(m);
  const isCount = /\b(how many|count|number of)\b/.test(m);

  // "When is my next/soonest deadline?" (without naming a task)
  if (/\b(next|soonest|closest|first)\s+(deadline|due)\b/.test(m) || /\bwhen is my next deadline\b/.test(m)) {
    const open = tasks
      .filter((t) => t.status !== "done" && t.status !== "missed")
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
    if (!open.length) {
      return {
        reply: "You have no open deadlines right now — your plate is clear.",
        chips: ["How many tasks do I have?", "Plan my day", "What are my goals?"],
      };
    }
    const t = open[0];
    const r = computeRisk(t, { now, events });
    return {
      reply: `Your next deadline is **${t.title}** — due **${dueText(t.deadline, now)}**.\n\n${r.message}`,
      chips: ["What should I work on now?", "Show all deadlines", "Show risks"],
    };
  }

  const categoryHint =
    Boolean(category) &&
    /\b(when|what|whats|what's|how|show|list|find|any|which|check|tell|about|status|next)\b/.test(m);
  if (!taskKeywords && !isCount && !categoryHint) return null;

  let statusFilter: "open" | "done" | "missed" | "in_progress" | "all" = "open";
  if (/\bmissed\b/.test(m)) statusFilter = "missed";
  else if (/\b(completed|finished|done)\b/.test(m) && !/\b(not done|unfinished|incomplete)\b/.test(m)) {
    statusFilter = "done";
  } else if (/\b(in[ -]?progress|started|working on)\b/.test(m)) statusFilter = "in_progress";
  else if (/\b(all)\b/.test(m)) statusFilter = "all";

  let items = tasks.filter((t) => {
    if (statusFilter === "open") return t.status !== "done" && t.status !== "missed";
    if (statusFilter === "all") return true;
    return t.status === statusFilter;
  });
  if (category) items = items.filter((t) => t.category.toLowerCase() === category);
  if (statusFilter === "open" && /\b(overdue|past due|late)\b/.test(m)) {
    items = items.filter((t) => new Date(t.deadline).getTime() < now.getTime());
  }

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = dateKey(tomorrow);
  const todayKey = dateKey(now);

  if (statusFilter === "open" && timeFilter && timeFilter !== "overdue") {
    items = items.filter((t) => {
      const d = new Date(t.deadline);
      if (timeFilter === "today") return dateKey(d) === todayKey;
      if (timeFilter === "tomorrow") return dateKey(d) === tomorrowKey;
      if (timeFilter === "week") {
        const ms = d.getTime();
        return ms >= startOfToday.getTime() && ms <= now.getTime() + 7 * DAY_MS;
      }
      if (timeFilter === "upcoming") return d.getTime() >= now.getTime();
      return true;
    });
  }

  const count = items.length;
  const noun = count === 1 ? "task" : "tasks";
  const labelBits: string[] = [];
  if (timeFilter === "overdue") labelBits.push("overdue");
  if (timeFilter === "today") labelBits.push("due today");
  if (timeFilter === "tomorrow") labelBits.push("due tomorrow");
  if (timeFilter === "week") labelBits.push("due in the next 7 days");
  if (timeFilter === "upcoming") labelBits.push("upcoming");
  if (statusFilter === "done") labelBits.push("completed");
  if (statusFilter === "missed") labelBits.push("missed");
  if (statusFilter === "in_progress") labelBits.push("in progress");
  if (statusFilter === "open" && !labelBits.length) labelBits.push("open");
  if (category) labelBits.push(`in ${category}`);
  const label = labelBits.join(" ");

  if (isCount && statusFilter === "open" && !timeFilter && !category) {
    const open = tasks.filter((t) => t.status !== "done" && t.status !== "missed");
    const inProgress = open.filter((t) => t.status === "in_progress").length;
    const overdue = open.filter((t) => new Date(t.deadline).getTime() < now.getTime()).length;
    const done = tasks.filter((t) => t.status === "done").length;
    const missed = tasks.filter((t) => t.status === "missed").length;
    return {
      reply:
        `You have **${open.length} open ${open.length === 1 ? "task" : "tasks"}**` +
        ` (${inProgress} in progress, ${overdue} overdue) and **${done} completed**` +
        `${missed ? `, ${missed} missed` : ""}.`,
      chips: ["What's due today?", "What should I work on now?", "Show all tasks"],
    };
  }

  if (isCount) {
    return {
      reply:
        `You have **${count} ${label} ${noun}**.` +
        (count > 0
          ? `\n\n${items
              .slice(0, 5)
              .map((t) => taskLine(t, now, events))
              .join("\n")}`
          : ""),
      chips: ["What's due today?", "Show all tasks", "Plan my day"],
    };
  }

  if (!count) {
    const empty =
      timeFilter === "overdue"
        ? "Nothing is overdue — nicely done."
        : timeFilter === "today"
          ? "You have nothing due today."
          : timeFilter === "tomorrow"
            ? "Nothing is due tomorrow."
            : timeFilter === "week"
              ? "Nothing is due in the next 7 days."
              : statusFilter === "done"
                ? "You haven't completed any tasks yet."
                : statusFilter === "in_progress"
                  ? "No tasks are in progress right now."
                  : "You have no open tasks — your plate is clear.";
    return {
      reply: empty,
      chips: ["What are my goals?", "Plan my week", "Summarize my priorities"],
    };
  }

  const sorted = [...items].sort((a, b) => {
    if (timeFilter || statusFilter === "done" || statusFilter === "missed") {
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    }
    return computePriority(b, { now }).score - computePriority(a, { now }).score;
  });
  const shown = sorted.slice(0, 6);
  const more = sorted.length > shown.length ? `\n\n…and ${sorted.length - shown.length} more.` : "";
  const intro =
    label === "open"
      ? `Here are your open tasks (${count}):`
      : `Here's what's ${label} (${count}):`;
  return {
    reply: `${intro}\n\n${shown.map((t) => taskLine(t, now, events)).join("\n")}${more}`,
    chips: ["What should I work on now?", "Show risks", "Plan my week"],
  };
}

function eventDateLabel(iso: string, now: Date): string {
  const d = new Date(iso);
  if (dateKey(d) === dateKey(now)) return "Today";
  const tmr = new Date(now);
  tmr.setDate(tmr.getDate() + 1);
  if (dateKey(d) === dateKey(tmr)) return "Tomorrow";
  return formatDateShort(d);
}

function parseSlot(m: string, now: Date): { start: Date; end: Date; note?: string } | null {
  const match =
    m.match(/\b(?:at|around|by|from)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/) ??
    m.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const mer = match[3];
  if (Number.isNaN(hour) || hour > 23 || minute > 59) return null;
  if (mer === "pm" && hour < 12) hour += 12;
  if (mer === "am" && hour === 12) hour = 0;
  if (!mer && hour >= 1 && hour <= 7) hour += 12;
  if (!mer && hour > 23) return null;

  const durMatch = m.match(/\bfor\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/);
  let duration = 60;
  if (durMatch) {
    const n = Number(durMatch[1]);
    duration = /^(hour|hr|h)/.test(durMatch[2]) ? n * 60 : n;
  }

  const start = new Date(now);
  if (/\btomorrow\b/.test(m)) start.setDate(start.getDate() + 1);
  start.setHours(hour, minute, 0, 0);

  let note: string | undefined;
  if (start.getTime() < now.getTime()) {
    start.setDate(start.getDate() + 1);
    note = `${start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} today has already passed`;
  }
  const end = new Date(start.getTime() + duration * 60_000);
  return { start, end, note };
}

function freeWindowsToday(now: Date, events: CalendarEvent[]): { start: Date; end: Date }[] {
  const dayStart = new Date(now);
  dayStart.setHours(8, 0, 0, 0);
  const dayEnd = new Date(now);
  dayEnd.setHours(22, 0, 0, 0);
  let cursor = Math.max(now.getTime(), dayStart.getTime());
  const endMs = dayEnd.getTime();
  if (cursor >= endMs) return [];
  const busy = events
    .filter((e) => dateKey(new Date(e.start)) === dateKey(now))
    .map((e) => ({ s: new Date(e.start).getTime(), e: new Date(e.end).getTime() }))
    .sort((a, b) => a.s - b.s);
  const out: { start: Date; end: Date }[] = [];
  for (const b of busy) {
    if (b.s > cursor) out.push({ start: new Date(cursor), end: new Date(Math.min(b.s, endMs)) });
    cursor = Math.max(cursor, b.e);
    if (cursor >= endMs) break;
  }
  if (cursor < endMs) out.push({ start: new Date(cursor), end: new Date(endMs) });
  return out
    .filter((w) => w.end.getTime() - w.start.getTime() >= 30 * 60_000)
    .slice(0, 4);
}

function answerCalendar(
  m: string,
  events: CalendarEvent[],
  now: Date
): PlannerOutput | null {
  if (
    !/\b(calendar|meeting|meetings|event|events|appointment|appointments|agenda|standup|free|available|busy)\b/.test(
      m
    )
  ) {
    return null;
  }
  const sorted = [...events].sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
  );

  // "Am I free at 3pm?" / "Do I have time tomorrow at 10:30?"
  if (/\b(free|available|busy|time at|open at)\b/.test(m) && /\b(at|around|by|from|\d{1,2}(:\d{2})?\s*(am|pm))\b/.test(m)) {
    const slot = parseSlot(m, now);
    if (slot) {
      const conflicts = events.filter(
        (e) =>
          new Date(e.start).getTime() < slot.end.getTime() &&
          new Date(e.end).getTime() > slot.start.getTime()
      );
      const label = slot.start.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      });
      const note = slot.note ? `${slot.note} — checking ${eventDateLabel(slot.start.toISOString(), now).toLowerCase()} instead. ` : "";
      if (conflicts.length) {
        const list = conflicts
          .map((e) => `**${e.title}** (${formatTime(e.start)}–${formatTime(e.end)})`)
          .join(", ");
        return {
          reply: `${note}You're busy at ${label}: ${list}.`,
          chips: ["What's my calendar today?", "Plan my day", "When am I free?"],
        };
      }
      return {
        reply: `${note}You're free at ${label} — no events on your calendar in that window.`,
        chips: ["What's my calendar today?", "Plan my day", "What should I work on now?"],
      };
    }
  }

  // "When am I free?" (no specific time)
  if (/\b(when am i free|free time|when am i available|open slots?)\b/.test(m) && !/\b(at|around|by|from)\b/.test(m)) {
    const windows = freeWindowsToday(now, events);
    const todayMeetings = events.filter((e) => dateKey(new Date(e.start)) === dateKey(now)).length;
    if (!windows.length) {
      return {
        reply:
          "I don't see a free 30-minute window left today in your 8 AM–10 PM working day. Want me to look at tomorrow?",
        chips: ["What's my calendar tomorrow?", "Plan my day", "Show risks"],
      };
    }
    const lines = windows
      .map((w) => `- **${formatTime(w.start.toISOString())}–${formatTime(w.end.toISOString())}**`)
      .join("\n");
    return {
      reply:
        `${todayMeetings ? `Around your ${todayMeetings} event${todayMeetings === 1 ? "" : "s"} today` : "Your calendar is clear today"}, these are your free windows:\n\n${lines}`,
      chips: ["What's on my calendar?", "Plan my day", "What should I work on now?"],
    };
  }

  // "Next meeting/event?"
  if (/\b(next|upcoming)\b.*\b(meeting|event|appointment|call|class)\b/.test(m)) {
    const next = sorted.find((e) => new Date(e.end).getTime() >= now.getTime());
    if (!next) {
      return {
        reply: "You have no upcoming meetings or events on your calendar.",
        chips: ["What should I work on now?", "Plan my day", "Show risks"],
      };
    }
    return {
      reply:
        `Your next event is **${next.title}** — ${eventDateLabel(next.start, now)}, ${formatTime(next.start)}–${formatTime(next.end)}${next.location ? ` at ${next.location}` : ""}.`,
      chips: ["What's my calendar today?", "When am I free?", "Plan my day"],
    };
  }

  const todayKey = dateKey(now);
  const tmr = new Date(now);
  tmr.setDate(tmr.getDate() + 1);
  const tomorrowKey = dateKey(tmr);
  let selected: CalendarEvent[];
  let label: string;

  if (/\btomorrow\b/.test(m)) {
    selected = sorted.filter((e) => dateKey(new Date(e.start)) === tomorrowKey);
    label = "tomorrow";
  } else if (/\btoday\b/.test(m)) {
    selected = sorted.filter((e) => dateKey(new Date(e.start)) === todayKey);
    label = "today";
  } else if (/\b(this week|next week|next 7 days|week)\b/.test(m)) {
    selected = sorted.filter((e) => {
      const ms = new Date(e.start).getTime();
      return ms >= now.getTime() && ms <= now.getTime() + 7 * DAY_MS;
    });
    label = "in the next 7 days";
  } else {
    selected = sorted
      .filter((e) => new Date(e.end).getTime() >= now.getTime())
      .slice(0, 6);
    label = "upcoming";
  }

  if (!selected.length) {
    return {
      reply: `Your calendar is clear ${label.includes("next") || label === "tomorrow" || label === "today" ? label : "— no upcoming events"}.`,
      chips: ["Plan my day", "What should I work on now?", "Show risks"],
    };
  }
  const lines = selected
    .slice(0, 6)
    .map(
      (e) =>
        `- **${e.title}** — ${eventDateLabel(e.start, now)}, ${formatTime(e.start)}–${formatTime(e.end)}${e.location ? ` · ${e.location}` : ""}`
    )
    .join("\n");
  return {
    reply: `Here's your calendar ${label} (${selected.length}):\n\n${lines}`,
    chips: ["When am I free?", "Plan my day", "What should I work on now?"],
  };
}

function answerGoals(goals: Goal[], m: string, now: Date): PlannerOutput | null {
  if (!/\b(goal|goals|milestone|milestones|roadmap|objective|target)\b/.test(m)) return null;
  if (!goals.length) {
    return {
      reply: "You don't have any goals set up yet. Add one in the Goals view and I'll help break it into milestones.",
      chips: ["What are my habits?", "Plan my week", "How many tasks do I have?"],
    };
  }
  const specific = goals.find((g) => m.includes(g.title.toLowerCase()));
  const chosen = specific ? [specific] : goals;
  const lines = chosen
    .slice(0, 5)
    .map((g) => {
      const pct = Math.round(clamp(g.progress) * 100);
      const next = g.milestones?.find((ms) => !ms.done);
      const target = g.targetDate
        ? ` · target ${formatDateShort(g.targetDate)}`
        : "";
      const milestone = next ? ` · next: ${next.title}` : " · all milestones done";
      return `- **${g.title}** — ${pct}% complete${target}${milestone}`;
    })
    .join("\n");
  if (specific) {
    const g = specific;
    const ms = (g.milestones ?? [])
      .map((x) => `- ${x.done ? "✓" : "○"} ${x.title}${x.done ? "" : ` (~${x.etaWeeks}w)`}`)
      .join("\n");
    const pct = Math.round(clamp(g.progress) * 100);
    const days = g.targetDate
      ? Math.max(0, Math.ceil(hoursUntil(g.targetDate, now) / 24))
      : null;
    return {
      reply:
        `**${g.title}** is **${pct}% complete**${days !== null ? ` with about ${days} day${days === 1 ? "" : "s"} until its target date (${formatDateShort(g.targetDate)})` : ""}.` +
        `${g.description ? `\n\n${g.description}` : ""}${ms ? `\n\nMilestones:\n${ms}` : ""}`,
      chips: ["What are my other goals?", "What should I work on now?", "Plan my week"],
    };
  }
  return {
    reply: `Here's where your goals stand (${goals.length}):\n\n${lines}`,
    chips: ["What's my next deadline?", "Plan my week", "How am I doing?"],
  };
}

function habitStreak(habit: Habit, now: Date): number {
  const done = new Set(habit.completed ?? []);
  const cursor = new Date(now);
  if (!done.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (done.has(dateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function answerHabits(habits: Habit[], m: string, now: Date): PlannerOutput | null {
  if (!/\b(habit|habits|streak|routine)\b/.test(m)) return null;
  if (!habits.length) {
    return {
      reply: "You don't have any habits tracked yet. Add one in the Habits view and I'll keep an eye on your streaks.",
      chips: ["What are my goals?", "Plan my day", "How am I doing?"],
    };
  }
  const todayKey = dateKey(now);
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((day + 6) % 7));
  const startKey = dateKey(monday);
  const specific = habits.find((h) => m.includes(h.name.toLowerCase()));
  const chosen = specific ? [specific] : habits;
  const lines = chosen
    .slice(0, 8)
    .map((h) => {
      const doneToday = (h.completed ?? []).includes(todayKey);
      const thisWeek = (h.completed ?? []).filter((d) => d >= startKey && d <= todayKey).length;
      const streak = habitStreak(h, now);
      return `- **${h.name}** — ${doneToday ? "✓ done today" : "○ not done today"} · ${thisWeek}/${h.targetPerWeek ?? 7} this week${streak ? ` · ${streak}-day streak` : ""}`;
    })
    .join("\n");
  return {
    reply: `${specific ? `**${specific.name}** status` : "Here are your habits today"}:\n\n${lines}`,
    chips: ["What are my goals?", "How am I doing?", "Plan my day"],
  };
}

function answerSummary(
  tasks: Task[],
  events: CalendarEvent[],
  productivity: ProductivityDay[],
  now: Date
): PlannerOutput {
  const briefing = generateBriefing(tasks, events, now);
  const load = detectOverload(tasks, events, now);
  const prod = computeProductivityScore(tasks, productivity, now);
  const delta =
    prod.delta === 0
      ? "steady versus last week"
      : `${prod.delta > 0 ? "up" : "down"} ${Math.abs(prod.delta)} points versus last week`;
  return {
    reply: `${briefing}\n\n${load.message}\n\nProductivity score: **${prod.score}/100 (${prod.label})** — ${delta}.`,
    chips: ["What should I work on now?", "Show risks", "Plan my day"],
  };
}

function tryMath(message: string): PlannerOutput | null {
  const expr = message
    .trim()
    .toLowerCase()
    .replace(/^(what\s+is|what's|whats|calculate|compute|solve|how\s+much\s+is)\s+/, "")
    .replace(/[?=]+\s*$/, "")
    .replace(/\s+/g, "");
  if (!expr || !/^[\d+\-*/().]+$/.test(expr) || !/\d/.test(expr)) return null;
  if (!/[+\-*/]/.test(expr)) return null;

  let pos = 0;
  function parseExpr(): number {
    let value = parseTerm();
    while (pos < expr.length && (expr[pos] === "+" || expr[pos] === "-")) {
      const op = expr[pos++];
      const rhs = parseTerm();
      value = op === "+" ? value + rhs : value - rhs;
    }
    return value;
  }
  function parseTerm(): number {
    let value = parseFactor();
    while (pos < expr.length && (expr[pos] === "*" || expr[pos] === "/")) {
      const op = expr[pos++];
      const rhs = parseFactor();
      value = op === "*" ? value * rhs : value / rhs;
    }
    return value;
  }
  function parseFactor(): number {
    if (expr[pos] === "(") {
      pos += 1;
      const value = parseExpr();
      if (expr[pos] !== ")") throw new Error("paren");
      pos += 1;
      return value;
    }
    if (expr[pos] === "-") {
      pos += 1;
      return -parseFactor();
    }
    const start = pos;
    while (pos < expr.length && /[\d.]/.test(expr[pos])) pos += 1;
    if (start === pos) throw new Error("number");
    return Number(expr.slice(start, pos));
  }
  try {
    const value = parseExpr();
    if (pos !== expr.length || !Number.isFinite(value)) return null;
    const rendered = Number.isInteger(value) ? String(value) : String(Math.round(value * 1e9) / 1e9);
    return {
      reply: `That's **${rendered}**.`,
      chips: ["What's due today?", "Plan my day", "Summarize my priorities"],
    };
  } catch {
    return null;
  }
}

export function planFromMessage(input: PlannerInput): PlannerOutput {
  const now = input.now ?? new Date();
  const message = input.message.trim();
  const tasks = input.tasks ?? [];
  const events = input.events ?? [];
  const goals = input.goals ?? [];
  const habits = input.habits ?? [];
  const pinnedBlocks = input.pinnedBlocks ?? [];
  const m = message.toLowerCase();
  const list = ranked(tasks, now);

  const cfg = input.settings ?? {};
  const clampInt = (value: unknown, fallback: number, lo: number, hi: number): number => {
    if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
    return Math.max(lo, Math.min(hi, Math.round(value)));
  };
  const dayStartHour = clampInt(cfg.dayStartHour, 8, 0, 23);
  let dayEndHour = clampInt(cfg.dayEndHour, 22, 1, 24);
  if (dayEndHour <= dayStartHour) dayEndHour = Math.min(24, dayStartHour + 1);
  const maxFocusMin = clampInt(cfg.maxFocusMin, 90, 15, 480);
  const breakMin = clampInt(cfg.breakMin, 15, 0, 180);
  const schedOpts = {
    tasks,
    events,
    now,
    pinnedBlocks,
    dayStartHour,
    dayEndHour,
    maxFocusMin,
    breakMin,
  };

  if (!message) {
    return {
      reply: "Ask me anything — about your tasks, deadlines, calendar, priorities, goals, or habits.",
      chips: ["What's due today?", "Plan my week", "Summary"],
    };
  }

  const planWeek = (): PlannerOutput => {
    const { days: rangeDays, unplaced } = generateRange({ ...schedOpts, days: 7 });
    const lines: string[] = [];
    for (let d = 0; d < rangeDays.length; d++) {
      const { date, blocks } = rangeDays[d];
      const focus = blocks.filter((b) => b.kind === "focus");
      if (!focus.length) continue;
      const label = d === 0 ? "Today" : date.toLocaleDateString("en-US", { weekday: "long" });
      const titles: string[] = [];
      for (const b of focus) if (titles[titles.length - 1] !== b.title) titles.push(b.title);
      const items = titles
        .slice(0, 3)
        .map((t) => `${formatTime(focus.find((f) => f.title === t)!.start)} ${t}`)
        .join(" · ");
      lines.push(`**${label}** — ${items}${titles.length > 3 ? " …" : ""}`);
    }
    const warn = unplaced.length
      ? `\n\n⚠️ ${unplaced.length} item${unplaced.length > 1 ? "s" : ""} won't fit this week (${unplaced.map((u) => u.title).slice(0, 2).join(", ")}). Consider trimming scope.`
      : "";
    return {
      reply:
        `Here's a plan for your week, weighted by priority and deadline risk:\n\n${lines.join("\n")}${warn}\n\n` +
        `I front-loaded the highest-risk work and spread the rest so nothing piles up. Say the word and I'll drop it on your calendar.`,
      schedule: generateSchedule(schedOpts).blocks,
      chips: ["Regenerate", "Show risks", "Add a task"],
    };
  };

  const planDay = (): PlannerOutput => {
    const { blocks, unplaced } = generateSchedule(schedOpts);
    const focus = blocks.filter((b) => b.kind === "focus");
    if (!focus.length && !list.length) {
      return {
        reply: "Nothing to schedule yet. Add a task or two and I'll build your day around them.",
        chips: ["Add a task", "What are my goals?", "Help"],
      };
    }
    const timeline = blocks
      .filter((b) => b.kind !== "buffer")
      .slice(0, 8)
      .map((b) => {
        const tag = b.kind === "event" ? "📅" : b.kind === "break" ? "☕" : b.rescue ? "🚨" : "🎯";
        return `${formatTime(b.start)}–${formatTime(b.end)}  ${tag} ${b.title}`;
      })
      .join("\n");
    const warn = unplaced.length
      ? `\n\n⚠️ I couldn't fit ${unplaced.length} item${unplaced.length > 1 ? "s" : ""} today (${unplaced
          .map((u) => u.title)
          .slice(0, 2)
          .join(", ")}). They're tight — consider trimming scope or clearing an evening slot.`
      : "";
    const soonest = list[0]
      ? `\n\nStart with **${list[0].t.title}** — ${Math.round(hoursUntil(list[0].t.deadline, now))}h to its deadline.`
      : "";
    return {
      reply: `Here's your day, built around your meetings and weighted by priority:\n\n\`\`\`\n${timeline}\n\`\`\`${soonest}${warn}`,
      schedule: blocks,
      chips: ["Regenerate", "What's most urgent?", "Reschedule around a new meeting"],
    };
  };

  const action = handleAction(message, {
    tasks,
    events,
    now,
    goals,
    habits,
    settings: input.settings,
    pinnedBlocks,
  });
  if (action) return action;

  if (isPlanningCommand(m)) {
    return /\b(week|next 7 days|weekly|7[- ]day)\b/.test(m) ? planWeek() : planDay();
  }
  if (/^(regenerate|re-?optimize|rescue (my )?deadlines?)\b/.test(m)) {
    return planDay();
  }

  const smallTalk = greetingOrHelp(m, now, tasks.length > 0);
  if (smallTalk) return smallTalk;

  if (/^(what time is it|what's the time|whats the time|current time)\b/.test(m)) {
    return {
      reply: `It's **${formatTime(now.toISOString())}** on ${formatDateShort(now)}.`,
      chips: ["What's due today?", "What's my calendar today?", "Plan my day"],
    };
  }
  if (/^(what('s| is)? (today('s)? date|the date)|what day is (it|today)|what('s| is) today)\b/.test(m)) {
    const date = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    return {
      reply: `Today is **${date}**, and it's ${formatTime(now.toISOString())}.`,
      chips: ["What's due today?", "What's on my calendar?", "Plan my day"],
    };
  }

  let mentioned = findMentionedTask(message, tasks);
  if (
    !mentioned &&
    /\b(it|its|that task|this task|that one|the task|top one|the first one)\b/.test(m)
  ) {
    mentioned = findTaskFromHistory(input.history, tasks);
  }
  if (!mentioned && /\b(top one|first one|that one|that task|this task)\b/.test(m) && list.length) {
    mentioned = list[0].t;
  }
  if (mentioned) return answerTask(mentioned, m, now, events);

  if (/^(show|view|list|what are|what's|whats|open) (my |the )?(subtasks?|steps|breakdown)\b/.test(m)) {
    const target = findTaskFromHistory(input.history, tasks) ?? list[0]?.t;
    if (target) return answerTask(target, "subtasks", now, events);
    return {
      reply: "There are no open tasks to break down yet — add one first and I'll split it into steps.",
      chips: ["Show my tasks", "Plan my day", "What's due today?"],
    };
  }
  if (/^(break (it|that|this) down|break down (it|the top one|that)|split (it|that) up)\b/.test(m)) {
    const target = list[0]?.t;
    if (target) return answerTask(target, "subtasks", now, events);
    return {
      reply: "There's no open task to break down yet — add one first and I'll split it into steps.",
      chips: ["Show my tasks", "Plan my day", "What's due today?"],
    };
  }

  const goalAnswer = answerGoals(goals, m, now);
  if (goalAnswer) return goalAnswer;

  const habitAnswer = answerHabits(habits, m, now);
  if (habitAnswer) return habitAnswer;

  const calendarAnswer = answerCalendar(m, events, now);
  if (calendarAnswer) return calendarAnswer;

  const taskAnswer = answerTaskQuery(m, tasks, events, now);
  if (taskAnswer) return taskAnswer;

  if (
    /\b(miss|risks?|behind|late|on track|make it|slip|danger|delayed)\b/.test(m) &&
    /\b(deadline|deadlines|task|tasks|am i|going to|going|risks?|miss|behind|late|at risk)\b/.test(m)
  ) {
    const atRisk = list
      .map((x) => ({ ...x, r: computeRisk(x.t, { now, events }) }))
      .filter((x) => x.r.risk >= 55)
      .sort((a, b) => b.r.risk - a.r.risk);
    if (!atRisk.length) {
      return {
        reply:
          "Good news — nothing is in the danger zone right now. Everything has enough runway before its deadline.",
        chips: ["Plan my day", "What should I work on now?", "Summarize my priorities"],
      };
    }
    const lines = atRisk
      .slice(0, 4)
      .map((x) => `- **${x.t.title}** — ${x.r.risk}% miss risk. ${x.r.message}`)
      .join("\n");
    return {
      reply: `Here's what could slip:\n\n${lines}\n\nWant me to rebuild your day around the riskiest ones?`,
      chips: ["Rescue my deadlines", "Break down the top one", "Plan my day"],
    };
  }

  if (
    /\b(most urgent|top priority|highest priority|what should i (do|work on|start)|what('s| is) (next|first)|what now|start with|focus now|where should i start|what('s| is) my priority)\b/.test(
      m
    )
  ) {
    if (!list.length) {
      return {
        reply:
          "You're all clear — nothing open right now. Want me to pull tomorrow's work forward?",
        chips: ["Plan my week", "What are my goals?", "How am I doing?"],
      };
    }
    const top = list[0];
    const risk = computeRisk(top.t, { now, events });
    return {
      reply:
        `Do **${top.t.title}** next. ${top.p.reason}\n\n` +
        `It needs about ${formatDuration(top.t.estimateMin * (1 - top.t.progress))} more. ${risk.message} ${risk.recommendation}`,
      chips: ["When is it due?", "Show risks", "Show my day"],
    };
  }

  if (
    /\b(summar\w*|brief\w*|overview|how am i doing|productivity|burnout|overload|status report|how('s| is) my day|catch me up|what('s| is) going on|my status|how are things)\b/.test(
      m
    )
  ) {
    return answerSummary(tasks, events, input.productivity ?? [], now);
  }

  if (isDayOverviewQuery(m)) return planDay();

  // Common planning question that isn't phrased as an explicit command.
  if (/\b(what should i do|what do i do|help me (out|prioritize|organize|plan))\b/.test(m)) {
    if (list.length) {
      const top = list[0];
      const risk = computeRisk(top.t, { now, events });
      return {
        reply:
          `Start with **${top.t.title}**. ${top.p.reason}\n\nIt needs about ${formatDuration(workRemainingMin(top.t))} more. ${risk.message} ${risk.recommendation}`,
        chips: ["When is it due?", "Show risks", "Plan my day"],
      };
    }
    return planDay();
  }

  // Simple arithmetic works offline.
  const math = tryMath(message);
  if (math) return math;

  if (
    /\b(weather|news|stock|sports? score|who won|capital of|president|translate|write (me )?(a|an) (poem|essay|email|story))\b/.test(
      m
    ) ||
    /^(what|who|where|when|why|how|define|explain|tell me about|can you)\b/.test(m)
  ) {
    return {
      reply:
        "I can't answer open-ended general questions reliably in offline mode because no LLM key is configured. " +
        "I can answer anything about your tasks, deadlines, calendar, priorities, goals, habits, and schedule — and quick calculations. " +
        "Add `OPENROUTER_API_KEY` to the backend or frontend environment to unlock full open-ended answers.",
      chips: ["What's due today?", "What should I work on now?", "Summarize my priorities"],
    };
  }

  return {
    reply:
      `I heard: “${message}”. I'm currently running without an LLM key, so I can't reason about that freely — ` +
      "but I can look up tasks, deadlines, calendar events, goals, habits, risks, and your schedule. " +
      "Add `OPENROUTER_API_KEY` to enable open-ended answers, or ask me something about your workspace.",
    chips: ["What's due tomorrow?", "What's on my calendar?", "Summarize my priorities"],
  };
}
