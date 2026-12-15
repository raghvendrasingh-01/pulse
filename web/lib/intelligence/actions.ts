import type {
  AppSettings,
  CalendarEvent,
  Goal,
  GoalMilestone,
  Habit,
  HabitCadence,
  Mutation,
  Priority,
  ScheduleBlock,
  Task,
} from "@/lib/types";
import { clamp, dateKey, formatDate, formatTime } from "@/lib/utils";
import { computePriority } from "./priority";
import { suggestMilestones } from "./breakdown";

/**
 * Offline Jarvis actions — natural-language control of the whole Pulse workspace.
 *
 * When an LLM key is configured the model calls the full tool surface (see
 * `web/app/api/chat/route.ts` and `api/app/llm.py`). Without a key this
 * deterministic parser mirrors `api/app/intelligence/actions.py` so chat can
 * still create, complete, reschedule, delete, navigate, and configure
 * everything in Pulse.
 */

export interface ActionOutput {
  reply: string;
  chips?: string[];
  mutations?: Mutation[];
}

export interface ActionInput {
  tasks: Task[];
  events: CalendarEvent[];
  now?: Date;
  goals?: Goal[];
  habits?: Habit[];
  settings?: Partial<AppSettings>;
  pinnedBlocks?: ScheduleBlock[];
}

interface WhenResult {
  start: Date;
  hasDate: boolean;
  hasTime: boolean;
  explicit: boolean;
}

// JavaScript Date#getDay() uses Sunday = 0, so keep this map in sync.
const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3,
  april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sep: 9, sept: 9,
  october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};

const CATEGORY_WORDS = ["study", "work", "personal", "health", "interview", "project", "finance", "other"];
const PRIORITY_WORDS = ["critical", "high", "medium", "low"];

const NAV_PATHS: Record<string, string> = {
  dashboard: "/dashboard", home: "/dashboard",
  tasks: "/tasks", task: "/tasks", todo: "/tasks", todos: "/tasks",
  calendar: "/calendar",
  planner: "/planner", planning: "/planner", schedule: "/planner",
  chat: "/chat", jarvis: "/chat",
  habits: "/habits", habit: "/habits",
  goals: "/goals", goal: "/goals",
  analytics: "/analytics", stats: "/analytics", statistics: "/analytics",
  insights: "/analytics", reports: "/analytics",
  settings: "/settings", setting: "/settings", preferences: "/settings",
};

const DAY_RE_PATTERN = String.raw`\b(?:today|tonight|tomorrow|tmrw|day after tomorrow|` +
  String.raw`next\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday|` +
  String.raw`mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)|` +
  String.raw`this\s+(?:week|morning|afternoon|evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|` +
  String.raw`(?:on|by|before|from)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|` +
  String.raw`mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)|` +
  String.raw`\bin\s+\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m|days?|weeks?)\b|` +
  String.raw`\b(?:january|february|march|april|may|june|july|august|september|october|november|december|` +
  String.raw`jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+\d{1,2}(?:st|nd|rd|th)?\b|` +
  String.raw`\b\d{4}-\d{2}-\d{2}\b|` +
  String.raw`\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|` +
  String.raw`mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b)\b`;

const DAY_RE = new RegExp(DAY_RE_PATTERN, "i");
const WHEN_CUT_RE = new RegExp(
  DAY_RE_PATTERN +
    String.raw`|\b(?:due|by|on)\s+|` +
    String.raw`\b(?:at|around|by|before|after|from|until)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b|` +
    String.raw`\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|` +
    String.raw`\bfor\s+\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m)\b|` +
    String.raw`\bin\s+the\s+(?:morning|afternoon|evening)\b`,
  "i"
);

const HABIT_ACTION_RE =
  /^(?:i\s+)?(mark|set|complete|finish|check\s+off|tick|log|did|do|done\s+with|undo|unmark|uncheck|skip|reset|clear)\b(.*)$/i;

const EVENT_WORD_RE =
  /\b(?:meeting|meetings|event|events|appointment|appointments|class|lecture|standup|call|sync|session|interview|calendar|lunch|dinner|coffee|flight)\b/;

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normCmd(raw: string): string {
  let s = (raw || "").trim().replace(/\s+/g, " ");
  s = s.replace(/^(?:(?:hey|hi|ok|okay|please)\s+)+/i, "");
  s = s.replace(/^(?:(?:can|could|would|will)\s+you(?:\s+please)?|please)\s+/i, "");
  s = s.replace(/^please\s+/i, "");
  s = s.replace(/\s+please[.!?]*$/i, "");
  return s.trim();
}

function isQuery(m: string): boolean {
  return /^(?:what|whats|what's|when|where|why|how|who|which|is|are|was|were|do|does|did|show|tell|list|find)\b/.test(
    m
  );
}

function matchScore(title: string, cmdLower: string): number {
  const t = (title || "").toLowerCase().trim();
  if (!t) return 0;
  if (new RegExp(`\\b${escapeRe(t)}\\b`).test(cmdLower)) return 1000 + t.length;
  const stop = new Set([
    "the", "a", "an", "my", "your", "task", "tasks", "goal", "goals", "habit", "habits",
    "event", "events", "on", "at", "to", "for", "from", "by", "due", "please", "new",
    "done", "complete", "completed", "finish", "finished", "mark", "set", "change",
    "update", "delete", "remove", "move", "reschedule", "add", "create", "start",
    "begin", "past", "today", "tomorrow", "of", "in",
  ]);
  const tokens = (t.match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !stop.has(w));
  if (!tokens.length) return 0;
  const matched = tokens.filter((tok) => new RegExp(`\\b${escapeRe(tok)}\\b`).test(cmdLower));
  if (!matched.length) return 0;
  const ratio = matched.length / tokens.length;
  if (ratio < 0.5) return 0;
  return matched.length * 100 + Math.floor(ratio * 100) + matched.reduce((s, tok) => s + tok.length, 0);
}

function bestMatch<T>(items: T[], cmdLower: string, nameOf: (item: T) => string): { item: T | null; ties: T[] } {
  const scored: { score: number; item: T }[] = [];
  for (const item of items) {
    const score = matchScore(nameOf(item), cmdLower);
    if (score > 0) scored.push({ score, item });
  }
  if (!scored.length) return { item: null, ties: [] };
  scored.sort((a, b) => b.score - a.score);
  const topScore = scored[0].score;
  const ties = scored.filter((s) => s.score === topScore).map((s) => s.item);
  if (ties.length > 1) return { item: null, ties };
  return { item: scored[0].item, ties: [] };
}

function findTask(
  query: string,
  tasks: Task[],
  openOnly = false
): { task: Task | null; ties: Task[] } {
  const pool = openOnly ? tasks.filter((t) => t.status !== "done" && t.status !== "missed") : tasks;
  const { item, ties } = bestMatch(pool, query.toLowerCase(), (t) => t.title);
  return { task: item, ties };
}

function findEvent(query: string, events: CalendarEvent[]) {
  const { item, ties } = bestMatch(events, query.toLowerCase(), (e) => e.title);
  return { event: item, ties };
}

function findGoal(query: string, goals: Goal[]) {
  const { item, ties } = bestMatch(goals, query.toLowerCase(), (g) => g.title);
  return { goal: item, ties };
}

function findHabit(query: string, habits: Habit[]) {
  const { item, ties } = bestMatch(habits, query.toLowerCase(), (h) => h.name);
  return { habit: item, ties };
}

function stripQuotes(text: string): string {
  let t = text.trim();
  if (t.length >= 2 && t[0] === t[t.length - 1] && (t[0] === "'" || t[0] === '"')) {
    t = t.slice(1, -1).trim();
  }
  return t;
}

function cleanTitle(text: string): string {
  let t = text.trim().replace(/^(?:(?:to|called|named|titled|about)\s+|[:,-]\s*)/i, "");
  t = stripQuotes(t);
  const cut = WHEN_CUT_RE.exec(t);
  if (cut && cut.index > 0) t = t.slice(0, cut.index);
  else if (cut && cut.index === 0) t = "";
  t = t.replace(/[\s,;:.-]+$/g, "");
  t = t.replace(/\b(?:due|by|on|at|from|until|to|before|for|this|next)$/i, "").trim();
  t = t.replace(/[\s,;:.-]+$/g, "");
  t = stripQuotes(t);
  if (t) t = t[0].toUpperCase() + t.slice(1);
  return t;
}

function to24(hour: number, mer: string | undefined, fallbackPm = false): number {
  if (mer === "pm" && hour < 12) return hour + 12;
  if (mer === "am" && hour === 12) return 0;
  if (!mer) {
    if (fallbackPm && hour < 12) return hour + 12;
    if (hour >= 1 && hour <= 7) return hour + 12;
  }
  return hour;
}

function parseClock(text: string): [number, number] | null {
  const m =
    text.match(/\b(?:at|by|around|before|after|from)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ??
    null;
  if (m) {
    const hour = Number(m[1]);
    const minute = Number(m[2] ?? 0);
    if (hour > 23 || minute > 59) return null;
    return [to24(hour, m[3].toLowerCase()), minute];
  }
  const m2 = text.match(/\b(?:at|by|around|before|after)\s+(\d{1,2})(?::(\d{2}))?(?!\d)/i);
  if (m2) {
    const hour = Number(m2[1]);
    const minute = Number(m2[2] ?? 0);
    if (hour > 23 || minute > 59) return null;
    return [to24(hour, undefined), minute];
  }
  return null;
}

function atMidnight(base: Date): Date {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function parseWhen(cmd: string, now: Date, defaultHour = 18): WhenResult {
  const m = cmd.toLowerCase();

  const inMatch = m.match(/\bin\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|days?|weeks?)\b/);
  if (inMatch) {
    const amount = Number(inMatch[1]);
    const unit = inMatch[2];
    if (/^(?:hour|hr|h)/.test(unit)) {
      return { start: new Date(now.getTime() + amount * 3_600_000), hasDate: true, hasTime: true, explicit: true };
    }
    if (/^(?:minute|min|m)/.test(unit)) {
      return { start: new Date(now.getTime() + amount * 60_000), hasDate: true, hasTime: true, explicit: true };
    }
    if (/^week/.test(unit)) {
      return { start: new Date(now.getTime() + amount * 7 * 86_400_000), hasDate: true, hasTime: false, explicit: true };
    }
    return { start: new Date(now.getTime() + amount * 86_400_000), hasDate: true, hasTime: false, explicit: true };
  }

  let targetDate: Date | null = null;
  let dateFound = false;

  const iso = m.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const y = Number(iso[1]);
    const mo = Number(iso[2]);
    const d = Number(iso[3]);
    const cand = new Date(y, mo - 1, d);
    if (cand.getFullYear() === y && cand.getMonth() === mo - 1 && cand.getDate() === d) {
      targetDate = cand;
      dateFound = true;
    }
  }

  if (!dateFound) {
    const monthM = m.match(
      /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+(\d{1,2})(?:st|nd|rd|th)?\b/
    );
    if (monthM) {
      const month = MONTHS[monthM[1]];
      const day = Number(monthM[2]);
      let cand = new Date(now.getFullYear(), month - 1, day);
      if (cand.getMonth() !== month - 1) cand = new Date(1900, 0, 1);
      else {
        if (cand.getTime() < atMidnight(now).getTime()) {
          cand = new Date(now.getFullYear() + 1, month - 1, day);
        }
        targetDate = cand;
        dateFound = true;
      }
    }
  }

  if (!dateFound) {
    const monthOnly = m.match(
      /\b(?:in\s+|by\s+|before\s+|until\s+|for\s+|during\s+|to\s+)?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/
    );
    if (monthOnly && /\b(?:in|by|before|until|for|during|to)\s+/.test(m)) {
      const month = MONTHS[monthOnly[1]];
      let year = now.getFullYear();
      if (month < now.getMonth() + 1) year += 1;
      targetDate = new Date(year, month, 0); // last day of month (month is 1-based)
      dateFound = true;
    }
  }

  if (!dateFound) {
    if (/\bday after tomorrow\b/.test(m)) {
      targetDate = addDays(now, 2);
      dateFound = true;
    } else if (/\btomorrow\b|\btmrw\b/.test(m)) {
      targetDate = addDays(now, 1);
      dateFound = true;
    } else if (/\btoday\b|\btonight\b/.test(m)) {
      targetDate = new Date(now);
      dateFound = true;
    } else if (/\bnext week\b/.test(m)) {
      targetDate = addDays(now, 7);
      dateFound = true;
    } else if (/\bnext month\b/.test(m)) {
      targetDate = addDays(now, 30);
      dateFound = true;
    } else {
      const wd = m.match(
        /\b(?:(next|this|coming)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/
      );
      if (wd) {
        const prefix = wd[1];
        const targetWd = WEEKDAYS[wd[2]];
        let delta = (targetWd - now.getDay() + 7) % 7;
        if (prefix === "next" && delta === 0) delta = 7;
        targetDate = addDays(now, delta);
        dateFound = true;
      }
    }
  }

  const clock = parseClock(m);
  let timeWord: number | null = null;
  if (clock === null) {
    const tw = m.match(/\b(?:tomorrow|today|this|in the|next)\s+(morning|afternoon|evening)\b|\b(noon|midday|midnight)\b/);
    if (tw) {
      const word = tw[1] ?? tw[2];
      const map: Record<string, number> = {
        morning: 9, afternoon: 14, evening: 19, noon: 12, midday: 12, midnight: 23,
      };
      timeWord = map[word] ?? null;
    } else if (/\btonight\b/.test(m)) {
      timeWord = 20;
    }
  }
  const hasTime = clock !== null || timeWord !== null;
  const hour = clock ? clock[0] : timeWord !== null ? timeWord : defaultHour;
  const minute = clock ? clock[1] : 0;

  if (targetDate !== null && !hasTime) {
    const start = atMidnight(targetDate);
    start.setHours(defaultHour, 0, 0, 0);
    return { start, hasDate: true, hasTime: false, explicit: true };
  }
  if (targetDate === null && hasTime) {
    const start = new Date(now);
    start.setHours(hour, minute, 0, 0);
    if (start.getTime() < now.getTime()) start.setDate(start.getDate() + 1);
    return { start, hasDate: false, hasTime: true, explicit: true };
  }
  if (targetDate === null && !hasTime) {
    const start = addDays(now, 1);
    start.setHours(defaultHour, 0, 0, 0);
    return { start, hasDate: false, hasTime: false, explicit: false };
  }
  const start = atMidnight(targetDate as Date);
  start.setHours(hour, minute, 0, 0);
  return { start, hasDate: true, hasTime: true, explicit: true };
}

function parseDurationMinutes(m: string, fallback = 60): number {
  const dur = m.match(/\bfor\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i);
  if (!dur) return fallback;
  const amount = Number(dur[1]);
  return /^(?:hour|hr|h)/i.test(dur[2]) ? amount * 60 : amount;
}

function parseEventRange(cmd: string, now: Date, defaultHour = 9): { start: Date; end: Date; when: WhenResult } {
  const m = cmd.toLowerCase();
  const when = parseWhen(cmd, now, defaultHour);
  const rangeMatch = m.match(
    /\b(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|\bto\b|\buntil\b)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/
  );
  if (rangeMatch) {
    const sh = Number(rangeMatch[1]);
    const sm = Number(rangeMatch[2] ?? 0);
    let smer = rangeMatch[3];
    const eh = Number(rangeMatch[4]);
    const em = Number(rangeMatch[5] ?? 0);
    let emer = rangeMatch[6];
    if (sh <= 23 && eh <= 23 && sm <= 59 && em <= 59) {
      if (!smer && emer) smer = emer;
      if (!emer && smer) emer = smer;
      let startH = to24(sh, smer, false);
      let endH = to24(eh, emer, false);
      if (endH <= startH && !emer && endH < 12) endH += 12;
      if (endH <= startH && emer === "pm" && smer === "pm" && startH >= 12 && startH - 12 < endH) {
        startH -= 12;
      }
      const start = new Date(when.start);
      start.setHours(startH, sm, 0, 0);
      if (!when.hasDate && start.getTime() < now.getTime()) start.setDate(start.getDate() + 1);
      const end = new Date(start);
      end.setHours(endH, em, 0, 0);
      if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
      return {
        start,
        end,
        when: { start, hasDate: true, hasTime: true, explicit: true },
      };
    }
  }
  const duration = parseDurationMinutes(m, 60);
  const start = when.start;
  const end = new Date(start.getTime() + duration * 60_000);
  return { start, end, when };
}

function dueLabel(dt: Date, now: Date): string {
  if (dateKey(dt) === dateKey(now)) return `today at ${formatTime(dt.toISOString())}`;
  if (dateKey(dt) === dateKey(addDays(now, 1))) return `tomorrow at ${formatTime(dt.toISOString())}`;
  return `${formatDate(dt.toISOString())} at ${formatTime(dt.toISOString())}`;
}

function dateLabel(dt: Date, now: Date): string {
  if (dateKey(dt) === dateKey(now)) return "Today";
  if (dateKey(dt) === dateKey(addDays(now, 1))) return "Tomorrow";
  return formatDate(dt.toISOString());
}

function inferCategory(text: string): string {
  const t = text.toLowerCase();
  if (/\b(interview|resume|leetcode|dsa|mock)\b/.test(t)) return "interview";
  if (/\b(study|read|reading|assignment|exam|homework|chapter|lecture|course|learn)\b/.test(t)) return "study";
  if (/\b(gym|workout|run|health|doctor|dentist|meditat|yoga|sleep|diet)\b/.test(t)) return "health";
  if (/\b(finance|budget|bill|invoice|tax|pay|payment|rent|expense)\b/.test(t)) return "finance";
  if (/\b(project|feature|ship|release|deploy|build|launch)\b/.test(t)) return "project";
  if (/\b(personal|family|birthday|gift|clean|groc|errand|call mom)\b/.test(t)) return "personal";
  if (/\b(work|email|report|meeting|client|standup|sprint|review|presentation|deck)\b/.test(t)) return "work";
  return "other";
}

function inferIcon(text: string): string {
  const t = text.toLowerCase();
  if (/\b(read|book|study|learn)\b/.test(t)) return "BookOpen";
  if (/\b(gym|workout|run|exercise|fitness)\b/.test(t)) return "Dumbbell";
  if (/\b(code|program|build|leetcode|dsa|project)\b/.test(t)) return "Code2";
  if (/\b(meditat|mind|journal|sleep)\b/.test(t)) return "Brain";
  if (/\b(water|drink|hydrat)\b/.test(t)) return "GlassWater";
  return "Sparkles";
}

function parseEstimateMin(cmd: string): number {
  const m = cmd.match(
    /\b(?:for|takes?|estimate(?:d)?(?:\s+at)?|about)\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i
  );
  if (!m) return 60;
  const amount = Number(m[1]);
  const minutes = /^(?:hour|hr|h)/i.test(m[2]) ? amount * 60 : amount;
  return Math.max(5, Math.round(minutes));
}

function parseMinutesAny(text: string, fallback = 60): number {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i);
  if (!m) {
    const n = text.match(/\b(\d{1,3})\b/);
    return n ? Math.max(5, Number(n[1])) : fallback;
  }
  const amount = Number(m[1]);
  const minutes = /^(?:hour|hr|h)/i.test(m[2]) ? amount * 60 : amount;
  return Math.max(5, Math.round(minutes));
}

const DEFAULT_CHIPS = ["Show all tasks", "Plan my day", "What's due today?"];
const GOAL_CHIPS = ["What are my goals?", "Plan my week", "What's due today?"];

function handleTaskCreate(cmd: string, m: string, now: Date): ActionOutput | null {
  let rest: string | null = null;
  const patterns = [
    /^(?:add|create|new|make|set up|log)\s+(?:me\s+)?(?:a\s+|an\s+|new\s+|another\s+)?(?:task|todo|to-do|reminder)\b[\s:,-]*(.*)$/i,
    /^(?:add|create|new|make)\s+(.+?)\s+to\s+(?:my\s+)?(?:tasks?|to-?dos?)\s*$/i,
    /^remind me to\s+(.+)$/i,
  ];
  for (const pat of patterns) {
    const mm = cmd.match(pat);
    if (mm) {
      rest = mm[1];
      break;
    }
  }
  if (rest === null) return null;

  const title = cleanTitle(rest);
  if (!title) {
    return {
      reply: "What should the task be? Try “Add a task to prep my interview tomorrow at 5pm”.",
      chips: ["Add a task to review notes due tomorrow", "What's due today?", "Plan my day"],
      mutations: [],
    };
  }
  const when = parseWhen(cmd, now, 18);
  const deadline = when.start;
  const estimate = parseEstimateMin(cmd);
  const category = inferCategory(title);
  let difficulty: Task["difficulty"] = "medium";
  if (/\b(hard|complex|difficult|huge|big)\b/.test(m)) difficulty = "hard";
  else if (/\b(easy|quick|simple|small)\b/.test(m)) difficulty = "easy";
  let importance: number | undefined;
  if (/\b(urgent|asap|critical|high priority|most important)\b/.test(m)) importance = 5;
  const taskPayload: Partial<Task> & { title: string; deadline: string } = {
    title,
    category,
    difficulty,
    estimateMin: estimate,
    deadline: deadline.toISOString(),
  };
  if (importance !== undefined) taskPayload.importance = importance;
  return {
    reply: `Added **${title}** to your tasks — due **${dueLabel(deadline, now)}** (${category}, ~${estimate} min).`,
    chips: ["Plan my day", "What's due today?", "Show all tasks"],
    mutations: [{ type: "create", task: taskPayload }],
  };
}

function handleEventCreate(cmd: string, m: string, now: Date): ActionOutput | null {
  const em = cmd.match(/^(?:add|create|schedule|new|book|put|set up|plan)\s+(.*)$/i);
  if (!em) return null;
  if (/\b(?:tasks?|to-?dos?|notes?|reminders?|goals?|habits?|subtasks?)\b/.test(m)) return null;
  let rest = em[1];
  const hasEventWord = /\b(calendar|meeting|meetings|appointment|appointments|event|events|call|class|lecture|standup|sync|interview|session|lunch|dinner|breakfast|coffee|party|flight|train|doctor|dentist|gym|workout)\b/.test(
    m
  );
  if (!hasEventWord) return null;
  rest = rest.replace(/^(?:a\s+|an\s+|new\s+|another\s+)?(?:calendar\s+)?/i, "");
  rest = rest.replace(/^(?:event|calendar event)\b[\s:,-]*/i, "");
  rest = rest.replace(/\s+(?:to|on|in|onto)\s+(?:my\s+|the\s+)?calendar\b.*$/i, "");
  const title = cleanTitle(rest);
  if (!title) {
    return {
      reply: "What's the event title? Try “Add a meeting with Sam tomorrow at 3pm”.",
      chips: ["Add a meeting tomorrow at 3pm", "What's on my calendar?", "Plan my day"],
      mutations: [],
    };
  }
  const { start, end } = parseEventRange(cmd, now, 9);
  let kind: CalendarEvent["kind"] = "event";
  if (/\b(dentist|doctor|gym|workout|lunch|dinner|breakfast|coffee|personal|family|party)\b/.test(m)) {
    kind = "personal";
  } else if (/\b(meeting|call|standup|interview|sync|appointment)\b/.test(m)) {
    kind = "meeting";
  } else if (/\b(class|lecture|seminar|course)\b/.test(m)) {
    kind = "class";
  }
  const label = dateLabel(start, now);
  return {
    reply: `Added **${title}** to your calendar — **${label === "Today" || label === "Tomorrow" ? label.toLowerCase() : label}**, ${formatTime(start.toISOString())}–${formatTime(end.toISOString())}.`,
    chips: ["What's on my calendar?", "Plan my day", "When am I free?"],
    mutations: [
      {
        type: "create_event",
        event: {
          title,
          start: start.toISOString(),
          end: end.toISOString(),
          kind,
        },
      },
    ],
  };
}

function handleGoalCreate(cmd: string, now: Date): ActionOutput | null {
  const gm = cmd.match(
    /^(?:add|create|new|make|set\s+up|set\s+(?:a|an|new|another))\s+(?:a\s+|an\s+|new\s+|another\s+)?(?:new\s+)?goal\b[\s:,-]*(.*)$/i
  );
  if (!gm) return null;
  const title = cleanTitle(gm[1]);
  if (!title) {
    return {
      reply: "What goal should I set up? Try “Create a goal to land a summer internship by October”.",
      chips: ["Create a goal to learn TypeScript", "What are my goals?", "Plan my week"],
      mutations: [],
    };
  }
  const milestonesRaw = suggestMilestones(title);
  const totalWeeks = milestonesRaw.reduce((s, x) => s + (x.etaWeeks || 1), 0) || 4;
  const when = parseWhen(cmd, now, 18);
  let target: Date;
  if (when.explicit && when.hasDate) target = when.start;
  else {
    target = new Date(now.getTime() + totalWeeks * 7 * 86_400_000);
    target.setHours(18, 0, 0, 0);
  }
  const stamp = Date.now();
  const milestones: GoalMilestone[] = milestonesRaw.map((x, i) => ({
    id: `gm-${stamp}-${i + 1}`,
    title: x.title,
    done: false,
    etaWeeks: x.etaWeeks || 1,
  }));
  const goal: Partial<Goal> & { title: string } = {
    title,
    description: "AI-generated roadmap",
    targetDate: target.toISOString(),
    progress: 0,
    category: inferCategory(title),
    milestones,
  };
  return {
    reply: `Created goal **${title}** with ${milestones.length} milestones, targeting **${dateLabel(target, now)}**.`,
    chips: ["What are my goals?", "Plan my week", "What should I work on now?"],
    mutations: [{ type: "create_goal", goal }],
  };
}

function handleHabitCreate(cmd: string, m: string): ActionOutput | null {
  const hm = cmd.match(
    /^(?:add|create|new|start|track|build)\s+(?:a\s+|an\s+|new\s+|another\s+)?(?:daily\s+|weekly\s+)?habit\b[\s:,-]*(.*)$/i
  );
  if (!hm) return null;
  const rest = hm[1];
  let cadence: HabitCadence = "daily";
  let target = 7;
  const freq = m.match(/\b(\d{1,2})\s*(?:times?|x|days?)\s*(?:a|per|each)\s*week\b/);
  if (freq) {
    target = Math.max(1, Math.min(14, Number(freq[1])));
    cadence = "weekly";
  } else if (/\b(?:weekdays?|workdays?|mon(?:day)?\s*(?:-|to)\s*fri(?:day)?)\b/.test(m)) {
    cadence = "weekdays";
    target = 5;
  } else if (/\b(?:weekly|once a week)\b/.test(m)) {
    cadence = "weekly";
    target = 1;
  } else if (/\b(?:daily|every day|each day|every single day)\b/.test(m)) {
    cadence = "daily";
    target = 7;
  }
  const nameText = rest.replace(
    /\b(?:daily|every day|each day|every single day|weekly|once a week|weekdays?|workdays?|\d{1,2}\s*(?:times?|x|days?)\s*(?:a|per|each)\s*week|mon(?:day)?\s*(?:-|to)\s*fri(?:day)?)\b/gi,
    " "
  );
  const name = cleanTitle(nameText).replace(/\s{2,}/g, " ").trim();
  if (!name) {
    return {
      reply: "What habit should I track? Try “Start a daily habit to read 20 pages”.",
      chips: ["Start a daily habit to meditate", "How are my habits?", "Plan my day"],
      mutations: [],
    };
  }
  const habit: Partial<Habit> & { name: string } = {
    name,
    icon: inferIcon(name),
    cadence,
    color: "brand",
    completed: [],
    targetPerWeek: target,
  };
  return {
    reply: `Started tracking **${name}** — ${cadence} (${target}× per week). Say “mark it done” whenever you complete it.`,
    chips: ["How are my habits?", "Plan my day", "What are my goals?"],
    mutations: [{ type: "create_habit", habit }],
  };
}

const SETTING_TOGGLES: { key: keyof AppSettings; label: string; pattern: RegExp }[] = [
  { key: "smartReminders", label: "smart reminders", pattern: /smart\s+reminders?/gi },
  { key: "dailyBriefing", label: "daily briefing", pattern: /daily\s+briefing|morning\s+briefing/gi },
  { key: "weeklyReview", label: "weekly review", pattern: /weekly\s+review/gi },
  { key: "deadlineAlerts", label: "deadline alerts", pattern: /deadline\s+(?:alerts?|warnings?)/gi },
  { key: "energyAware", label: "energy-aware scheduling", pattern: /energy[ -]?aware(?:\s+scheduling)?/gi },
  { key: "autoReschedule", label: "auto-reschedule", pattern: /auto[ -]?reschedul(?:e|ing)?/gi },
];

function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  return `${h % 12 || 12}${h < 12 ? "AM" : "PM"}`;
}

function settingPolarity(m: string, start: number, end: number): boolean | null {
  const window = m.slice(Math.max(0, start - 34), Math.min(m.length, end + 34));
  if (/\b(?:disable|deactivate|turn\s+off|switch\s+off|shut\s+off|stop|mute)\b|\boff\b/.test(window)) {
    return false;
  }
  if (/\b(?:enable|activate|turn\s+on|switch\s+on|unmute)\b|\bon\b/.test(window)) return true;
  return null;
}

function handleSettings(cmd: string, m: string): ActionOutput | null {
  if (/^(?:what|whats|what's|show|tell|list|how|do|does|did|are|is)\b/.test(m)) return null;
  const updates: Partial<AppSettings> = {};
  const parts: string[] = [];

  const wh = m.match(
    /\b(?:work(?:ing)?\s*(?:hours?|day)|workday|day\s+hours|hours)\b[^0-9]{0,20}(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|\bto\b|\buntil\b)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/
  );
  if (wh) {
    let sh = Number(wh[1]);
    const smer = wh[3];
    let eh = Number(wh[4]);
    const emer = wh[6];
    if (smer) sh = to24(sh, smer);
    if (emer) eh = to24(eh, emer);
    else if (eh < 12 && (eh <= 7 || eh < sh || sh >= 8)) eh += 12;
    if (sh === 24) sh = 0;
    if (sh >= 0 && sh <= 23 && eh >= 1 && eh <= 24 && eh > sh) {
      updates.dayStartHour = sh;
      updates.dayEndHour = eh;
      parts.push(`work hours ${hourLabel(sh)}–${hourLabel(eh % 24)}`);
    }
  }

  const sm2 = m.match(
    /\b(?:start|begin)\s+(?:my\s+|the\s+)?(?:work(?:ing)?\s+)?(?:day|work)\b.*?\b(?:at|by|to)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/
  );
  if (sm2) {
    let hour = Number(sm2[1]) % 24;
    if (sm2[3]) hour = to24(hour, sm2[3]);
    if (hour >= 0 && hour <= 23) {
      updates.dayStartHour = hour;
      parts.push(`day starts at ${hourLabel(hour)}`);
    }
  }

  const em2 = m.match(
    /\b(?:end|finish|close)\s+(?:my\s+|the\s+)?(?:work(?:ing)?\s+)?(?:day|work)\b.*?\b(?:at|by|to)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/
  );
  if (em2) {
    let hour = Number(em2[1]) % 24;
    const mer = em2[3];
    if (mer) hour = to24(hour, mer);
    else if (hour < 12) {
      const startH = updates.dayStartHour;
      if (hour <= 7 || (startH !== undefined && hour <= startH) || hour >= 8) hour += 12;
    }
    if (hour >= 1 && hour <= 24) {
      updates.dayEndHour = hour;
      parts.push(`day ends at ${hourLabel(hour % 24)}`);
    }
  }

  const focus =
    m.match(
      /\b(?:set|change|update|make)\s+(?:my\s+|the\s+)?(?:max\s+)?(?:focus|pomodoro|deep[ -]?work)(?:\s+(?:sessions?|blocks?|length|time|timer))?\s+(?:to|at|for|=)\s*(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b/
    ) ??
    m.match(/\bmax\s*focus\s*(?:to|=|:)?\s*(\d{1,3})\b/) ??
    m.match(
      /\b(?:focus|pomodoro)(?:\s+session)?\s+(?:length|time)\s+(?:to\s+|at\s+|is\s+)?(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b/
    );
  if (focus) {
    const val = Math.max(15, Math.min(480, Number(focus[1])));
    updates.maxFocusMin = val;
    parts.push(`max focus ${val} min`);
  }

  const brk =
    m.match(
      /\b(?:set|change|update|make)\s+(?:my\s+|the\s+)?break(?:s|\s+length|\s+time)?\s+(?:to|at|for|=)\s*(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b/
    ) ??
    m.match(/\bbreak\s+(?:length|time)\s+(?:to\s+|at\s+|is\s+)?(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b/);
  if (brk) {
    const val = Math.max(0, Math.min(180, Number(brk[1])));
    updates.breakMin = val;
    parts.push(`break ${val} min`);
  }

  const style =
    m.match(/\bplanning\s+style\b[^a-z]{0,20}\b(relaxed|balanced|aggressive)\b/) ??
    m.match(
      /\b(?:set|change|update|make)\s+(?:my\s+|the\s+)?(?:planning\s+)?style\s+(?:to\s+)?(relaxed|balanced|aggressive)\b/
    ) ??
    m.match(/\b(?:be|more)\s+(relaxed|balanced|aggressive)\s+(?:in\s+)?(?:planning|scheduling)\b/);
  if (style) {
    const val = style[1] as AppSettings["planningStyle"];
    updates.planningStyle = val;
    parts.push(`planning style ${val}`);
  }

  for (const toggle of SETTING_TOGGLES) {
    const re = new RegExp(toggle.pattern.source, "gi");
    let match: RegExpExecArray | null;
    while ((match = re.exec(m)) !== null) {
      const polarity = settingPolarity(m, match.index, match.index + match[0].length);
      if (polarity !== null) {
        if (toggle.key === "smartReminders") updates.smartReminders = polarity;
        else if (toggle.key === "dailyBriefing") updates.dailyBriefing = polarity;
        else if (toggle.key === "weeklyReview") updates.weeklyReview = polarity;
        else if (toggle.key === "deadlineAlerts") updates.deadlineAlerts = polarity;
        else if (toggle.key === "energyAware") updates.energyAware = polarity;
        else if (toggle.key === "autoReschedule") updates.autoReschedule = polarity;
        parts.push(`${toggle.label} ${polarity ? "on" : "off"}`);
      }
      if (match[0].length === 0) re.lastIndex += 1;
    }
  }

  if (!Object.keys(updates).length) return null;
  return {
    reply: `Updated settings: ${parts.join(", ")}.`,
    chips: ["Plan my day", "Show my day", "What's due today?"],
    mutations: [{ type: "update_settings", updates }],
  };
}

function handleNavigate(cmd: string, m: string): ActionOutput | null {
  const nav =
    cmd.match(
      /^(?:open|go\s+to|goto|take\s+me\s+to|jump\s+to|navigate(?:\s+to)?|switch\s+to|launch)\s+(?:the\s+|my\s+|me\s+to\s+the\s+)?([a-z][a-z ]*?)(?:\s+(?:page|view|tab|screen|section|workspace))?\s*[.!]*$/i
    ) ??
    cmd.match(/^show\s+(?:me\s+)?the\s+([a-z][a-z ]*?)\s+(?:page|view|tab|screen)\s*[.!]*$/i);
  let target: string | null = null;
  if (!nav) {
    if (/^(?:go\s+)?home$/i.test(m)) target = "dashboard";
    else return null;
  } else {
    const phrase = nav[1].trim().toLowerCase();
    const words = phrase.split(/\s+/);
    for (let i = words.length - 1; i >= 0; i--) {
      if (words[i] in NAV_PATHS) {
        target = words[i];
        break;
      }
    }
    if (!target) {
      for (const word of words) {
        for (const key of Object.keys(NAV_PATHS)) {
          if (new RegExp(`\\b${escapeRe(key)}\\b`).test(word)) {
            target = key;
            break;
          }
        }
        if (target) break;
      }
    }
    if (!target) return null;
  }
  const path = NAV_PATHS[target];
  const label = target === "todo" ? "Tasks" : target[0].toUpperCase() + target.slice(1);
  return {
    reply: `Opening **${label}**.`,
    chips: ["What's due today?", "Plan my day", "Summarize my priorities"],
    mutations: [{ type: "navigate", path }],
  };
}

function handleSync(m: string): ActionOutput | null {
  if (!/^(?:sync|connect|refresh|pull|import|load)\b/.test(m)) return null;
  const targets: ("calendar" | "tasks")[] = [];
  if (/\bcalendar\b/.test(m)) targets.push("calendar");
  if (/\btasks?\b|\bto-?dos?\b/.test(m)) targets.push("tasks");
  if (!targets.length) return null;
  const mutations: Mutation[] = targets.map((target) => ({ type: "sync_integration", target }));
  const labels: Record<string, string> = { calendar: "Google Calendar", tasks: "Google Tasks" };
  return {
    reply: `Syncing ${targets.map((t) => labels[t]).join(" and ")} into Pulse now.`,
    chips: ["What's on my calendar?", "What's due today?", "Plan my day"],
    mutations,
  };
}

function handlePin(
  cmd: string,
  m: string,
  now: Date,
  tasks: Task[],
  pinnedBlocks: ScheduleBlock[]
): ActionOutput | null {
  if (
    /^unpin\b/.test(m) ||
    (/^(?:clear|remove|delete)\b/.test(m) && /\b(?:pins?|pinned(?:\s+blocks?)?)\b/.test(m))
  ) {
    if (/\b(?:all|everything|every)\b/.test(m)) {
      return {
        reply: "Cleared all pinned focus blocks.",
        chips: ["Plan my day", "Show my day", "What's due today?"],
        mutations: [{ type: "unpin_block", all: true }],
      };
    }
    const { item: block, ties } = bestMatch(pinnedBlocks, m, (b) => b.title);
    if (ties.length) {
      return {
        reply: `Which pinned block did you mean: ${ties
          .slice(0, 3)
          .map((b) => `**${b.title}**`)
          .join(", ")}?`,
        chips: ["Show my day", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    if (!block) {
      return {
        reply: "I couldn't find that pinned block. Ask “Show my day” to see what's pinned.",
        chips: ["Show my day", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    return {
      reply: `Unpinned **${block.title || "focus block"}**.`,
      chips: ["Show my day", "Plan my day", "What's due today?"],
      mutations: [{ type: "unpin_block", id: block.id }],
    };
  }
  if (!/^pin\b/.test(m)) return null;
  const { start, end, when } = parseEventRange(cmd, now, 9);
  if (!when.hasTime) {
    return {
      reply: "When should I pin that block? Try “Pin a focus block tomorrow from 3pm to 5pm”.",
      chips: ["Show my day", "Plan my day", "What's due today?"],
      mutations: [],
    };
  }
  const { task } = findTask(m, tasks, true);
  let title: string;
  let block: Partial<ScheduleBlock> & { start: string; end: string };
  if (task) {
    title = task.title;
    block = {
      title,
      kind: "focus",
      start: start.toISOString(),
      end: end.toISOString(),
      taskId: task.id,
      pinned: true,
    };
  } else {
    let rest = cmd.replace(/^pin\b/i, "").trim();
    rest = rest.replace(/^(?:a\s+|an\s+|the\s+|my\s+)/i, "").trim();
    title = cleanTitle(rest) || "Focus block";
    block = {
      title,
      kind: "focus",
      start: start.toISOString(),
      end: end.toISOString(),
      pinned: true,
    };
  }
  return {
    reply: `Pinned **${title}** for ${dateLabel(start, now)} ${formatTime(start.toISOString())}–${formatTime(end.toISOString())}.`,
    chips: ["Show my day", "Plan my day", "What's due today?"],
    mutations: [{ type: "pin_block", block }],
  };
}

function priorityScore(task: Task, now: Date): number {
  try {
    return computePriority(task, { now }).score;
  } catch {
    return 0;
  }
}

function handleBreakdown(cmd: string, tasks: Task[], now: Date): ActionOutput | null {
  const bm = cmd.match(/^(?:break\s+down|split(?:\s+up)?)\s+(?:the\s+)?(.+?)(?:\s+into\s+.*)?$/i);
  if (!bm) return null;
  const targetText = bm[1].trim().toLowerCase();
  let task: Task | null = null;
  if (
    /^(?:it|that|this|that task|this task|that one|top one|the top one|the first one|first one|the top task)$/.test(
      targetText
    )
  ) {
    const openTasks = tasks
      .filter((t) => t.status !== "done" && t.status !== "missed")
      .sort((a, b) => priorityScore(b, now) - priorityScore(a, now));
    if (!openTasks.length) return null;
    task = openTasks[0];
  } else if (/\b(?:my\s+)?tasks?\b/.test(targetText) && !findTask(targetText, tasks).task) {
    return null;
  } else {
    const res = findTask(cmd.toLowerCase(), tasks, false);
    if (res.ties.length) {
      return {
        reply: `Which task should I break down: ${res.ties
          .slice(0, 3)
          .map((t) => `**${t.title}**`)
          .join(", ")}?`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!res.task) {
      return {
        reply: "I couldn't find that task to break down. Try naming it more specifically.",
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    task = res.task;
  }
  return {
    reply: `Breaking **${task.title}** into actionable subtasks…`,
    chips: ["Show my subtasks", "Plan my day", "What should I work on now?"],
    mutations: [{ type: "breakdown_task", taskId: task.id }],
  };
}

function handleSubtasks(cmd: string, m: string, tasks: Task[]): ActionOutput | null {
  if (!/\bsubtasks?\b/.test(m)) return null;
  const addM =
    cmd.match(
      /^(?:add|create)\s+(?:a\s+|new\s+)?subtask\s+(?:called\s+|titled\s+)?(.+?)\s+(?:to|for|under|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+)$/i
    ) ??
    cmd.match(
      /^(?:add|create)\s+(.+?)\s+as\s+(?:a\s+)?subtask\s+(?:to|for|of|under|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+)$/i
    );
  if (addM) {
    let subTitle = stripQuotes(addM[1]).trim();
    subTitle = subTitle.replace(/\b(?:done|complete)\b$/i, "").trim();
    let { task, ties } = findTask(addM[2], tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length) {
      return {
        reply: `Which task should I add that subtask to: ${ties
          .slice(0, 3)
          .map((t) => `**${t.title}**`)
          .join(", ")}?`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!task) {
      return {
        reply: "I couldn't find the task for that subtask. Name the parent task clearly.",
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!subTitle) return null;
    const estimate = parseEstimateMin(cmd);
    const mutation: Mutation = {
      type: "add_subtask",
      taskId: task.id,
      title: subTitle,
      ...(estimate !== 60 ? { estimateMin: estimate } : {}),
    };
    return {
      reply: `Added subtask **${subTitle}** to **${task.title}**.`,
      chips: ["Show my subtasks", "Plan my day", "What should I work on now?"],
      mutations: [mutation],
    };
  }

  const markM =
    cmd.match(
      /^(undo|unmark|uncheck|reopen|mark|complete|finish|check\s+off|tick|toggle)\s+(?:the\s+)?subtask\s+(.+?)(?:\s+(?:as\s+)?(done|complete|completed|finished))?(?:\s+(?:of|on|in|for)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+))?$/i
    ) ??
    cmd.match(
      /^(undo|unmark|uncheck|reopen|mark|complete|finish|check\s+off|tick|toggle)\s+(?:the\s+)?(.+?)\s+subtask(?:\s+(?:as\s+)?(done|complete|completed|finished))?(?:\s+(?:of|on|in|for)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+))?$/i
    );
  if (!markM) return null;
  const verb = markM[1].toLowerCase();
  let subQuery = stripQuotes(markM[2]).trim();
  subQuery = subQuery.replace(/\s+(?:as\s+)?(?:done|complete|completed|finished)$/i, "").trim();
  const taskQuery = markM[4];
  const candidates: { score: number; task: Task; sub: Task["subtasks"][number] }[] = [];
  let pool = tasks;
  if (taskQuery) {
    const parent = findTask(taskQuery, tasks, false).task;
    if (parent) pool = [parent];
  }
  for (const t of pool) {
    for (const s of t.subtasks ?? []) {
      const sc = matchScore(s.title, subQuery.toLowerCase());
      if (sc > 0) candidates.push({ score: sc, task: t, sub: s });
    }
  }
  if (!candidates.length) {
    return {
      reply: "I couldn't find that subtask. Try “Show my subtasks” to see what's open.",
      chips: ["Show my subtasks", "Show all tasks", "Plan my day"],
      mutations: [],
    };
  }
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length > 1 && candidates[0].score === candidates[1].score) {
    return {
      reply: `Which subtask did you mean: ${candidates
        .slice(0, 3)
        .map((c) => `**${c.sub.title}**`)
        .join(", ")}?`,
      chips: ["Show my subtasks", "Show all tasks", "Plan my day"],
      mutations: [],
    };
  }
  const { task, sub } = candidates[0];
  const wantDone = !/^(?:undo|unmark|uncheck|reopen)/.test(verb);
  if (verb === "toggle") {
    return {
      reply: `Toggled subtask **${sub.title}** on **${task.title}**.`,
      chips: ["Show my subtasks", "What should I work on now?", "Plan my day"],
      mutations: [{ type: "toggle_subtask", taskId: task.id, subtaskId: sub.id }],
    };
  }
  if (sub.done === wantDone) {
    const status = wantDone ? "already done" : "already open";
    return {
      reply: `Subtask **${sub.title}** on **${task.title}** is ${status}.`,
      chips: ["Show my subtasks", "What should I work on now?", "Plan my day"],
      mutations: [],
    };
  }
  return {
    reply: `Marked subtask **${sub.title}** ${wantDone ? "done" : "open"} on **${task.title}**.`,
    chips: ["Show my subtasks", "What should I work on now?", "Plan my day"],
    mutations: [{ type: "toggle_subtask", taskId: task.id, subtaskId: sub.id, done: wantDone }],
  };
}

function handleGoalActions(cmd: string, m: string, now: Date, goals: Goal[]): ActionOutput | null {
  if (!/\bgoals?\b|\bmilestones?\b/.test(m)) return null;

  const msMatch =
    cmd.match(
      /^(mark|set|complete|finish|check\s+off|tick|toggle|reopen|uncomplete|undo)\s+(?:the\s+|my\s+)?milestone\s+(.+?)\s+(?:as\s+)?(?:done|complete|completed|finished)(?:\s+(?:in|of|on|for|from)\s+(?:goal\s+)?(.+))?$/i
    ) ??
    cmd.match(
      /^(complete|finish|toggle|reopen|uncomplete|undo)\s+(?:the\s+|my\s+)?milestone\s+(.+?)(?:\s+(?:in|of|on|for|from)\s+(?:goal\s+)?(.+))?$/i
    );
  if (msMatch) {
    const verb = msMatch[1].toLowerCase();
    let subQuery = stripQuotes(msMatch[2]).trim();
    subQuery = subQuery.replace(/\s+(?:as\s+)?(?:done|complete|completed|finished)$/i, "").trim();
    const goalQuery = msMatch[3];
    let pool = goals;
    if (goalQuery) {
      const parent = findGoal(goalQuery, goals).goal;
      if (parent) pool = [parent];
    }
    const candidates: { score: number; goal: Goal; ms: GoalMilestone }[] = [];
    for (const g of pool) {
      for (const ms of g.milestones ?? []) {
        const sc = matchScore(ms.title, subQuery.toLowerCase());
        if (sc > 0) candidates.push({ score: sc, goal: g, ms });
      }
    }
    if (!candidates.length) {
      return {
        reply: "I couldn't find that milestone. Try “What are my goals?” to see your roadmaps.",
        chips: ["What are my goals?", "Plan my week", "What should I work on now?"],
        mutations: [],
      };
    }
    candidates.sort((a, b) => b.score - a.score);
    if (candidates.length > 1 && candidates[0].score === candidates[1].score) {
      return {
        reply: `Which milestone did you mean: ${candidates
          .slice(0, 3)
          .map((c) => `**${c.ms.title}**`)
          .join(", ")}?`,
        chips: ["What are my goals?", "Plan my week", "What should I work on now?"],
        mutations: [],
      };
    }
    const { goal, ms } = candidates[0];
    if (verb === "toggle") {
      return {
        reply: `Toggled milestone **${ms.title}** on **${goal.title}**.`,
        chips: ["What are my goals?", "What should I work on now?", "Plan my day"],
        mutations: [{ type: "toggle_milestone", goalId: goal.id, milestoneId: ms.id }],
      };
    }
    const wantDone = !/^(?:undo|uncomplete|reopen)/.test(verb);
    if (ms.done === wantDone) {
      return {
        reply: `Milestone **${ms.title}** on **${goal.title}** is ${ms.done ? "already complete" : "already open"}.`,
        chips: ["What are my goals?", "What should I work on now?", "Plan my day"],
        mutations: [],
      };
    }
    return {
      reply: `Marked milestone **${ms.title}** ${wantDone ? "done" : "open"} on **${goal.title}**.`,
      chips: ["What are my goals?", "What should I work on now?", "Plan my day"],
      mutations: [{ type: "toggle_milestone", goalId: goal.id, milestoneId: ms.id }],
    };
  }

  const completeM =
    cmd.match(
      /^(?:mark|set|complete|finish|achieve|close)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:as\s+)?(?:complete|completed|done|finished)$/i
    ) ??
    cmd.match(/^(?:complete|finish|achieve|close|mark)\s+(?:the\s+|my\s+)?goal\s+(.+)$/i);
  if (completeM) {
    let { goal, ties } = findGoal(completeM[1], goals);
    if (!goal) ({ goal, ties } = findGoal(m, goals));
    if (ties.length) {
      return {
        reply: `Which goal did you mean: ${ties
          .slice(0, 3)
          .map((g) => `**${g.title}**`)
          .join(", ")}?`,
        chips: GOAL_CHIPS,
        mutations: [],
      };
    }
    if (!goal) return { reply: "I couldn't find that goal.", chips: GOAL_CHIPS, mutations: [] };
    const milestones = (goal.milestones ?? []).map((ms) => ({
      id: ms.id,
      title: ms.title,
      done: true,
      etaWeeks: ms.etaWeeks,
    }));
    if (clamp(goal.progress) >= 1 && (goal.milestones ?? []).every((ms) => ms.done)) {
      return {
        reply: `Goal **${goal.title}** is already complete.`,
        chips: GOAL_CHIPS,
        mutations: [],
      };
    }
    return {
      reply: `Marked goal **${goal.title}** complete.`,
      chips: ["What are my goals?", "Plan my week", "What should I work on now?"],
      mutations: [{ type: "update_goal", id: goal.id, updates: { progress: 1, milestones } }],
    };
  }

  const progressM =
    cmd.match(
      /^(?:set|update|mark)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:progress\s+)?(?:to|at)\s+(\d{1,3})\s*%?$/i
    ) ??
    cmd.match(
      /^(?:set|update)\s+(?:the\s+)?progress\s+(?:of|for|on)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+to\s+(\d{1,3})\s*%?$/i
    );
  if (progressM) {
    let { goal, ties } = findGoal(progressM[1], goals);
    if (!goal) ({ goal, ties } = findGoal(m, goals));
    if (ties.length) return { reply: "Which goal did you mean?", chips: GOAL_CHIPS, mutations: [] };
    if (!goal) return { reply: "I couldn't find that goal.", chips: GOAL_CHIPS, mutations: [] };
    const pct = Math.max(0, Math.min(100, Number(progressM[2])));
    return {
      reply: `Updated **${goal.title}** to **${pct}% complete**.`,
      chips: ["What are my goals?", "What should I work on now?", "Plan my week"],
      mutations: [{ type: "update_goal", id: goal.id, updates: { progress: pct / 100 } }],
    };
  }

  const deleteM = cmd.match(/^(?:delete|remove|drop|discard|archive)\s+(?:the\s+|my\s+)?goal\s+(.+)$/i);
  if (deleteM) {
    let { goal, ties } = findGoal(deleteM[1], goals);
    if (!goal) ({ goal, ties } = findGoal(m, goals));
    if (ties.length) {
      return {
        reply: `Which goal should I remove: ${ties
          .slice(0, 3)
          .map((g) => `**${g.title}**`)
          .join(", ")}?`,
        chips: GOAL_CHIPS,
        mutations: [],
      };
    }
    if (!goal) return { reply: "I couldn't find that goal.", chips: GOAL_CHIPS, mutations: [] };
    return {
      reply: `Deleted goal **${goal.title}**.`,
      chips: GOAL_CHIPS,
      mutations: [{ type: "delete_goal", id: goal.id }],
    };
  }

  const renameM =
    cmd.match(/^(?:rename|retitle)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+to\s+(.+)$/i) ??
    cmd.match(
      /^(?:change|update)\s+(?:the\s+)?(?:title|name)\s+(?:of|for)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+to\s+(.+)$/i
    );
  if (renameM) {
    let { goal, ties } = findGoal(renameM[1], goals);
    if (!goal) ({ goal, ties } = findGoal(m, goals));
    if (ties.length || !goal) {
      return {
        reply: ties.length ? "Which goal should I rename?" : "I couldn't find that goal.",
        chips: GOAL_CHIPS,
        mutations: [],
      };
    }
    const newTitle = stripQuotes(renameM[2]).trim().replace(/[.!]+$/, "");
    return {
      reply: `Renamed goal **${goal.title}** to **${newTitle}**.`,
      chips: ["What are my goals?", "Plan my week", "What should I work on now?"],
      mutations: [{ type: "update_goal", id: goal.id, updates: { title: newTitle } }],
    };
  }

  const targetM =
    cmd.match(
      /^(?:reschedule|postpone|push|move|delay|change|set|update)\s+(?:the\s+)?(?:target(?:\s+date)?|deadline)\s+(?:of|for|on)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:to|for|by)\s+(.+)$/i
    ) ??
    cmd.match(
      /^(?:reschedule|postpone|push|move|delay)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:to|for|until|by)\s+(.+)$/i
    );
  if (targetM) {
    let { goal, ties } = findGoal(targetM[1], goals);
    if (!goal) ({ goal, ties } = findGoal(m, goals));
    if (ties.length || !goal) {
      return {
        reply: ties.length ? "Which goal should I reschedule?" : "I couldn't find that goal.",
        chips: GOAL_CHIPS,
        mutations: [],
      };
    }
    const when = parseWhen(cmd, now, 18);
    if (!when.explicit) {
      return {
        reply: "When should I move that goal's target date to?",
        chips: GOAL_CHIPS,
        mutations: [],
      };
    }
    const target = new Date(when.start);
    if (!when.hasTime) target.setHours(18, 0, 0, 0);
    return {
      reply: `Moved goal **${goal.title}** target to **${dateLabel(target, now)}**.`,
      chips: ["What are my goals?", "Plan my week", "What should I work on now?"],
      mutations: [
        { type: "update_goal", id: goal.id, updates: { targetDate: target.toISOString() } },
      ],
    };
  }
  return null;
}

function dayKeyOffset(now: Date, offsetDays = 0): string {
  return dateKey(addDays(now, offsetDays));
}

function handleHabitActions(cmd: string, m: string, now: Date, habits: Habit[], tasks: Task[]): ActionOutput | null {
  if (isQuery(m) || /^did\s+(?:i|we|you)\b/.test(m)) return null;

  const deleteM = cmd.match(
    /^(?:delete|remove|drop|quit|stop(?:\s+tracking)?)\s+(?:(?:the|my)\s+)?habit\s+(.+)$/i
  );
  if (deleteM) {
    const target = stripQuotes(deleteM[1]).trim();
    let { habit, ties } = findHabit(target, habits);
    if (!habit) ({ habit, ties } = findHabit(m, habits));
    if (ties.length) {
      return {
        reply: `Which habit did you mean: ${ties
          .slice(0, 3)
          .map((h) => `**${h.name}**`)
          .join(", ")}?`,
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    if (!habit) {
      return {
        reply: "I couldn't find that habit.",
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    return {
      reply: `Deleted habit **${habit.name}**.`,
      chips: ["How are my habits?", "Plan my day", "What's due today?"],
      mutations: [{ type: "delete_habit", id: habit.id }],
    };
  }

  const renameM =
    cmd.match(/^(?:rename|retitle)\s+(?:(?:the|my)\s+)?habit\s+(.+?)\s+to\s+(.+)$/i) ??
    cmd.match(
      /^(?:change|update)\s+(?:the\s+)?name\s+(?:of|for)\s+(?:(?:the|my)\s+)?habit\s+(.+?)\s+to\s+(.+)$/i
    );
  if (renameM) {
    let { habit, ties } = findHabit(renameM[1], habits);
    if (!habit) ({ habit, ties } = findHabit(m, habits));
    if (!habit) {
      return {
        reply: ties.length ? "Which habit should I rename?" : "I couldn't find that habit.",
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    const newName = stripQuotes(renameM[2]).trim().replace(/[.!]+$/, "");
    return {
      reply: `Renamed habit **${habit.name}** to **${newName}**.`,
      chips: ["How are my habits?", "Plan my day", "What's due today?"],
      mutations: [{ type: "update_habit", id: habit.id, updates: { name: newName } }],
    };
  }

  const freqM =
    cmd.match(
      /^(?:change|set|update|make)\s+(?:(?:the|my)\s+)?habit\s+(.+?)(?:\s+(?:frequency|target|schedule))?\s+to\s+(.+)$/i
    ) ??
    cmd.match(
      /^(?:change|set|update|make)\s+(.+?)\s+habit(?:\s+(?:frequency|target|schedule))?\s+to\s+(.+)$/i
    ) ??
    cmd.match(
      /^(?:change|set|update|make)\s+(.+?)(?:\s+(?:frequency|target|schedule))?\s+(?:to|as)\s+(.+)$/i
    );
  if (freqM) {
    const freqText = freqM[2].trim().toLowerCase();
    let cadence: HabitCadence | null = null;
    let target: number | null = null;
    const nfreq = freqText.match(/(\d{1,2})\s*(?:times?|x|days?)\s*(?:a|per|each)\s*week/);
    if (nfreq) {
      cadence = "weekly";
      target = Math.max(1, Math.min(14, Number(nfreq[1])));
    } else if (/\b(?:weekdays?|workdays?|mon(?:day)?\s*(?:-|to)\s*fri(?:day)?)\b/.test(freqText)) {
      cadence = "weekdays";
      target = 5;
    } else if (/\b(?:weekly|once\s+a\s+week)\b/.test(freqText)) {
      cadence = "weekly";
      target = 1;
    } else if (/\b(?:daily|every\s+day|each\s+day)\b/.test(freqText)) {
      cadence = "daily";
      target = 7;
    }
    if (cadence && target !== null) {
      let { habit, ties } = findHabit(freqM[1], habits);
      if (!habit) ({ habit, ties } = findHabit(m, habits));
      if (!habit) {
        return {
          reply: ties.length ? "Which habit should I update?" : "I couldn't find that habit.",
          chips: ["How are my habits?", "Plan my day", "What's due today?"],
          mutations: [],
        };
      }
      return {
        reply: `Updated habit **${habit.name}** to **${cadence}** (${target}× per week).`,
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [
          { type: "update_habit", id: habit.id, updates: { cadence, targetPerWeek: target } },
        ],
      };
    }
    return null;
  }

  const explicitHabit = /\bhabits?\b/.test(m);
  const actionM = cmd.match(HABIT_ACTION_RE);
  if (!actionM) return null;

  if (/\ball\s+(?:of\s+)?(?:my\s+|the\s+)?habits?\b|\bevery\s+habit\b/.test(m)) {
    if (!habits.length) {
      return {
        reply: "You don't have any habits tracked yet.",
        chips: ["Start a daily habit to read", "What are my goals?", "Plan my day"],
        mutations: [],
      };
    }
    const undo = /\b(?:undo|unmark|uncheck|skip|not\s+done|missed|didn'?t|didnt|clear|reset)\b/.test(m);
    const offset = /\byesterday\b/.test(m) ? -1 : 0;
    const day = dayKeyOffset(now, offset);
    const changed = habits.filter((h) => h.completed.includes(day) !== !undo);
    if (!changed.length) {
      return {
        reply: undo
          ? "No habits were marked done for that day."
          : "All habits are already marked done for that day.",
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    const mutations: Mutation[] = changed.map((h) => ({
      type: "set_habit_done",
      id: h.id,
      date: day,
      done: !undo,
    }));
    const dayWord = offset === -1 ? "yesterday" : "today";
    const verbWord = undo ? "Reopened" : "Marked";
    return {
      reply: `${verbWord} ${changed.length} habit${changed.length !== 1 ? "s" : ""} for ${dayWord}.`,
      chips: ["How are my habits?", "Plan my day", "What's due today?"],
      mutations,
    };
  }

  const verb = actionM[1].toLowerCase().replace(/\s+/g, " ");
  let rest = actionM[2].trim();
  let undo = ["undo", "unmark", "uncheck", "skip", "reset", "clear"].includes(verb);
  if (/\bnot\s+(?:done|complete|completed)\b/i.test(rest)) undo = true;
  rest = rest.replace(/^(?:(?:my|the|a|this|today'?s)\s+)?habits?\b[\s:,-]*/i, "");
  rest = rest.replace(/^(?:(?:my|the|a|this|today'?s)\s+)?habits?\b[\s:,-]*/i, "");
  let offset = 0;
  const dateM = rest.match(/(?:\s+(?:for|on))?\s+(today|yesterday)\s*$/i);
  if (dateM) {
    offset = dateM[1].toLowerCase() === "yesterday" ? -1 : 0;
    rest = rest.slice(0, dateM.index ?? 0).trim();
  }
  rest = rest.replace(/\s+(?:as\s+)?(?:done|complete|completed|finished|not\s+done|incomplete)\s*$/i, "");
  rest = rest.replace(/^(?:as\s+)?(?:done|complete|completed|finished|not\s+done)\b[\s,:-]*/i, "");
  let target = stripQuotes(rest).trim().replace(/[.!]+$/, "");
  target = target.replace(/\s+/g, " ");

  let habit: Habit | null = null;
  let ties: Habit[] = [];
  if (!target) {
    if (habits.length === 1) habit = habits[0];
    else if (!habits.length) {
      return {
        reply: "You don't have any habits tracked yet.",
        chips: ["Start a daily habit to read", "What are my goals?", "Plan my day"],
        mutations: [],
      };
    } else {
      return {
        reply: `Which habit? ${habits
          .slice(0, 4)
          .map((h) => `**${h.name}**`)
          .join(", ")}.`,
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
  } else {
    const res = findHabit(target, habits);
    habit = res.habit;
    ties = res.ties;
    if (!habit && explicitHabit) {
      const res2 = findHabit(m, habits);
      habit = res2.habit;
      ties = res2.ties;
    }
    if (!habit) {
      if (!explicitHabit) return null;
      return {
        reply: `I couldn't find a habit matching “${target}”.`,
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    if (ties.length) {
      return {
        reply: `Which habit did you mean: ${ties
          .slice(0, 3)
          .map((h) => `**${h.name}**`)
          .join(", ")}?`,
        chips: ["How are my habits?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
  }

  if (!explicitHabit) {
    const taskMatch = findTask(m, tasks, true).task;
    if (
      taskMatch &&
      matchScore(taskMatch.title, m) >= matchScore(habit.name, target.toLowerCase())
    ) {
      return null;
    }
  }

  const day = dayKeyOffset(now, offset);
  const isDone = habit.completed.includes(day);
  const wantDone = !undo;
  const dayWord = offset === -1 ? "yesterday" : "today";
  if (isDone === wantDone) {
    return {
      reply: `Habit **${habit.name}** is already marked ${wantDone ? "done" : "not done"} for ${dayWord}.`,
      chips: ["How are my habits?", "Plan my day", "What's due today?"],
      mutations: [],
    };
  }
  return {
    reply: `Marked habit **${habit.name}** ${wantDone ? "done" : "not done"} for ${dayWord}.`,
    chips: ["How are my habits?", "Plan my day", "What's due today?"],
    mutations: [{ type: "set_habit_done", id: habit.id, date: day, done: wantDone }],
  };
}

function maxScore(items: { title: string }[], cmdLower: string): number {
  return items.reduce((best, it) => Math.max(best, matchScore(it.title, cmdLower)), 0);
}

function handleEventActions(
  cmd: string,
  m: string,
  now: Date,
  events: CalendarEvent[],
  tasks: Task[]
): ActionOutput | null {
  const upd = cmd.match(/^(?:move|reschedule|shift|push|postpone|change|update|delay)\b(.+)$/i);
  const delCmd = cmd.match(/^(?:delete|remove|cancel|drop|discard|clear)\b(.+)$/i);
  if (!upd && !delCmd) return null;
  if (/\bgoal\b|\bhabit\b|\bmilestones?\b/.test(m)) return null;
  if (/\b(around|re-?plan|my day|my week|my schedule)\b/.test(m)) return null;

  const { event, ties: eventTies } = findEvent(m, events);
  const taskScore = maxScore(tasks, m);
  const eventScore = maxScore(events, m);
  const eventKeyword = EVENT_WORD_RE.test(m);

  if (!event) {
    if (eventTies.length) {
      return {
        reply: `Which event did you mean: ${eventTies
          .slice(0, 3)
          .map((e) => `**${e.title}**`)
          .join(", ")}?`,
        chips: ["What's on my calendar?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    if (eventKeyword && taskScore < 1000) {
      return {
        reply:
          "I couldn't find that event on your calendar. Ask “What's on my calendar?” to see upcoming events.",
        chips: ["What's on my calendar?", "Plan my day", "What's due today?"],
        mutations: [],
      };
    }
    return null;
  }
  if (eventScore < taskScore) return null;

  if (delCmd) {
    return {
      reply: `Removed **${event.title}** from your calendar.`,
      chips: ["What's on my calendar?", "Plan my day", "What's due today?"],
      mutations: [{ type: "delete_event", id: event.id }],
    };
  }

  const oldStart = new Date(event.start);
  const oldEnd = new Date(event.end);
  const when = parseWhen(cmd, now, oldStart.getHours());
  const rangeRe =
    /\b(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|\bto\b|\buntil\b)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
  let start: Date;
  let end: Date;
  if (rangeRe.test(m)) {
    const parsed = parseEventRange(cmd, now, oldStart.getHours());
    start = parsed.start;
    end = parsed.end;
  } else if (!when.explicit) {
    return {
      reply: "When should I move that event to? Try “Move it to tomorrow at 3pm”.",
      chips: ["What's on my calendar?", "Plan my day", "What's due today?"],
      mutations: [],
    };
  } else {
    const duration = Math.max(15 * 60_000, oldEnd.getTime() - oldStart.getTime());
    start = new Date(when.start);
    if (when.hasDate && !when.hasTime) {
      start.setHours(oldStart.getHours(), oldStart.getMinutes(), 0, 0);
    } else if (when.hasTime && !when.hasDate) {
      const cand = new Date(oldStart);
      cand.setHours(start.getHours(), start.getMinutes(), 0, 0);
      if (cand.getTime() < now.getTime()) cand.setTime(start.getTime());
      start = cand;
    }
    end = new Date(start.getTime() + duration);
  }
  return {
    reply: `Rescheduled **${event.title}** to **${dateLabel(start, now)}**, ${formatTime(start.toISOString())}–${formatTime(end.toISOString())}.`,
    chips: ["What's on my calendar?", "Plan my day", "When am I free?"],
    mutations: [
      {
        type: "update_event",
        id: event.id,
        updates: { start: start.toISOString(), end: end.toISOString() },
      },
    ],
  };
}

function handleTaskStatus(cmd: string, m: string, tasks: Task[]): ActionOutput | null {
  if (isQuery(m)) return null;
  const explicitTask = /\btasks?\b|\bto-?dos?\b|\bsubtasks?\b/.test(m);

  const doneM =
    cmd.match(/^(?:mark|set)\s+(.+?)\s+(?:as\s+)?(?:done|completed|complete|finished)$/i) ??
    cmd.match(/^(?:complete|finish|tick\s+off|check\s+off|close)\s+(.+)$/i);
  const startM =
    cmd.match(/^(?:start|begin|work\s+on|focus\s+on)\s+(.+)$/i) ??
    cmd.match(/^(?:mark|set)\s+(.+?)\s+(?:as\s+)?in[ -]?progress$/i);
  const reopenM = cmd.match(/^(?:reopen|uncomplete|reset)\s+(?:the\s+)?(?:task\s+)?(.+)$/i);
  const missedM =
    cmd.match(/^(?:mark|set)\s+(.+?)\s+(?:as\s+)?missed$/i) ??
    cmd.match(/^(?:mark|set)\s+(.+?)\s+(?:as\s+)?todo$/i);

  if (doneM || startM || reopenM || missedM) {
    let target = (doneM ?? startM ?? reopenM ?? missedM)![1];
    target = target.replace(/^(?:the\s+|my\s+|a\s+)?tasks?\b[\s:,-]*/i, "").trim();
    target = target
      .replace(/\s+(?:as\s+)?(?:done|completed|complete|finished|in[ -]?progress|missed|todo)\s*$/i, "")
      .trim();
    let { task, ties } = findTask(target, tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length) {
      return {
        reply: `Which task did you mean: ${ties
          .slice(0, 3)
          .map((t) => `**${t.title}**`)
          .join(", ")}?`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!task) {
      if (explicitTask) {
        return {
          reply: `I couldn't find a task matching “${target || cmd}”.`,
          chips: DEFAULT_CHIPS,
          mutations: [],
        };
      }
      return null;
    }
    if (doneM) {
      if (task.status === "done" && clamp(task.progress) >= 1) {
        return {
          reply: `Task **${task.title}** is already done.`,
          chips: ["What's due today?", "What should I work on now?", "Plan my day"],
          mutations: [],
        };
      }
      return {
        reply: `Marked **${task.title}** done. Nice work.`,
        chips: ["What's due today?", "What should I work on now?", "Plan my day"],
        mutations: [{ type: "update", id: task.id, updates: { status: "done", progress: 1 } }],
      };
    }
    if (startM) {
      if (task.status === "in_progress") {
        return {
          reply: `**${task.title}** is already in progress.`,
          chips: ["What should I work on now?", "Plan my day", "What's due today?"],
          mutations: [],
        };
      }
      return {
        reply: `Started **${task.title}** — marked it in progress.`,
        chips: ["What should I work on now?", "Plan my day", "What's due today?"],
        mutations: [{ type: "update", id: task.id, updates: { status: "in_progress" } }],
      };
    }
    if (reopenM) {
      return {
        reply: `Reopened **${task.title}**.`,
        chips: ["Show all tasks", "What should I work on now?", "Plan my day"],
        mutations: [{ type: "update", id: task.id, updates: { status: "todo", progress: 0 } }],
      };
    }
    const status: Task["status"] = missedM && /\bmissed\b/i.test(missedM[0]) ? "missed" : "todo";
    const updates: Partial<Task> = { status };
    if (status === "todo") updates.progress = 0;
    return {
      reply: `Marked **${task.title}** as ${status}.`,
      chips: ["Show all tasks", "What should I work on now?", "Plan my day"],
      mutations: [{ type: "update", id: task.id, updates }],
    };
  }

  const renM =
    cmd.match(/^(?:rename|retitle)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+to\s+(.+)$/i) ??
    cmd.match(
      /^(?:change|update)\s+(?:the\s+)?(?:title|name)\s+(?:of|for)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+to\s+(.+)$/i
    );
  if (renM) {
    let { task, ties } = findTask(renM[1], tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length || !task) {
      if (ties.length || explicitTask) {
        return {
          reply: ties.length ? "Which task should I rename?" : "I couldn't find that task.",
          chips: DEFAULT_CHIPS,
          mutations: [],
        };
      }
      return null;
    }
    const newTitle = stripQuotes(renM[2]).trim().replace(/[.!]+$/, "");
    return {
      reply: `Renamed **${task.title}** to **${newTitle}**.`,
      chips: ["Show all tasks", "What should I work on now?", "Plan my day"],
      mutations: [{ type: "update", id: task.id, updates: { title: newTitle } }],
    };
  }
  return null;
}

function continueTaskActions(cmd: string, m: string, now: Date, tasks: Task[]): ActionOutput | null {
  const explicitTask = /\btasks?\b|\bto-?dos?\b/.test(m);

  const progM =
    cmd.match(
      /^(?:set|update|mark)\s+(?:the\s+)?progress\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|at)\s+(\d{1,3})\s*%?$/i
    ) ??
    cmd.match(
      /^(?:set|update|mark)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:progress\s+)?(?:to\s+|at\s+)?(\d{1,3})\s*%\s*(?:progress|done|complete)?$/i
    ) ??
    cmd.match(
      /^(?:set|update|mark)\s+(?:the\s+)?progress\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|at)\s+(\d{1,3})\s*$/i
    );
  if (progM) {
    let { task, ties } = findTask(progM[1], tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length) {
      return {
        reply: `Which task did you mean: ${ties
          .slice(0, 3)
          .map((t) => `**${t.title}**`)
          .join(", ")}?`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!task) return { reply: "I couldn't find that task.", chips: DEFAULT_CHIPS, mutations: [] };
    const pct = Math.max(0, Math.min(100, Number(progM[2])));
    const updates: Partial<Task> = { progress: pct / 100 };
    if (pct >= 100) updates.status = "done";
    else if (pct > 0 && task.status === "todo") updates.status = "in_progress";
    return {
      reply: `Updated **${task.title}** to **${pct}% complete**.`,
      chips: ["What's due today?", "What should I work on now?", "Plan my day"],
      mutations: [{ type: "update", id: task.id, updates }],
    };
  }

  const priM =
    cmd.match(
      /^(?:set|change|mark|make)\s+(?:the\s+)?priority\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|as)\s+(critical|high|medium|low)(?:\s+priority)?$/i
    ) ??
    cmd.match(
      /^(?:set|change|mark|make)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:priority\s+)?(?:to|as)\s+(critical|high|medium|low)(?:\s+priority)?$/i
    ) ??
    cmd.match(
      /^(?:set|change|mark|make)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(critical|high|medium|low)\s+priority$/i
    );
  if (priM) {
    const level = priM[2].toLowerCase() as Priority;
    let { task, ties } = findTask(priM[1], tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length) {
      return {
        reply: `Which task did you mean: ${ties
          .slice(0, 3)
          .map((t) => `**${t.title}**`)
          .join(", ")}?`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!task) return { reply: "I couldn't find that task.", chips: DEFAULT_CHIPS, mutations: [] };
    const importance = { critical: 5, high: 4, medium: 3, low: 2 }[level];
    return {
      reply: `Set **${task.title}** priority to **${level}**.`,
      chips: ["What should I work on now?", "Show risks", "Plan my day"],
      mutations: [{ type: "update", id: task.id, updates: { manualPriority: level, importance } }],
    };
  }

  const catM =
    cmd.match(
      /^(?:set|change|move|update)\s+(?:the\s+)?category\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|into)\s+(study|work|personal|health|interview|project|finance|other)\b.*$/i
    ) ??
    cmd.match(
      /^(?:set|change|move|update)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:category\s+)?(?:to|into)\s+(study|work|personal|health|interview|project|finance|other)\s+category$/i
    );
  if (catM) {
    let { task, ties } = findTask(catM[1], tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length || !task) {
      return {
        reply: ties.length ? "Which task should I update?" : "I couldn't find that task.",
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    const category = catM[2].toLowerCase();
    return {
      reply: `Moved **${task.title}** to the **${category}** category.`,
      chips: DEFAULT_CHIPS,
      mutations: [{ type: "update", id: task.id, updates: { category } }],
    };
  }

  const estM =
    cmd.match(
      /^(?:set|change|update)\s+(?:the\s+)?estimate\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+to\s+(.+)$/i
    ) ??
    cmd.match(
      /^(?:set|change|update)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+estimate\s+(?:to|at)\s+(.+)$/i
    );
  if (estM) {
    let { task, ties } = findTask(estM[1], tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length || !task) {
      return {
        reply: ties.length ? "Which task should I update?" : "I couldn't find that task.",
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    const minutes = parseMinutesAny(estM[2]);
    return {
      reply: `Set **${task.title}** estimate to **${minutes} min**.`,
      chips: ["What should I work on now?", "Plan my day", "What's due today?"],
      mutations: [{ type: "update", id: task.id, updates: { estimateMin: minutes } }],
    };
  }

  const deadM =
    cmd.match(
      /^(?:reschedule|postpone|push|move|delay|shift|change|update|set)\s+(?:the\s+)?(?:deadline|due\s+date|due)\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|for|until|by)\s+(.+)$/i
    ) ??
    cmd.match(
      /^(?:reschedule|postpone|push|move|delay|shift|change|update|set)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:deadline|due\s+date)?\s*(?:to|until|for|by)\s+(.+)$/i
    );
  if (deadM) {
    let { task, ties } = findTask(deadM[1], tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length) {
      return {
        reply: `Which task did you mean: ${ties
          .slice(0, 3)
          .map((t) => `**${t.title}**`)
          .join(", ")}?`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!task) {
      if (explicitTask) return { reply: "I couldn't find that task.", chips: DEFAULT_CHIPS, mutations: [] };
      return null;
    }
    const when = parseWhen(cmd, now, 18);
    let newDeadline: Date | null = null;
    if (when.explicit) newDeadline = when.start;
    else {
      const deltaM = m.match(/\b(?:by|for)\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|days?|weeks?)\b/);
      if (deltaM) {
        const amount = Number(deltaM[1]);
        const unit = deltaM[2];
        const base = new Date(task.deadline);
        const ms = /^h/.test(unit)
          ? amount * 3_600_000
          : /^week/.test(unit)
            ? amount * 7 * 86_400_000
            : amount * 86_400_000;
        newDeadline = new Date(base.getTime() + ms);
      }
    }
    if (!newDeadline) {
      return {
        reply: "When should I reschedule it to? Try “Move it to Friday at 3pm”.",
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    return {
      reply: `Rescheduled **${task.title}** — now due **${dueLabel(newDeadline, now)}**.`,
      chips: ["What should I work on now?", "Show risks", "Plan my day"],
      mutations: [
        { type: "update", id: task.id, updates: { deadline: newDeadline.toISOString() } },
      ],
    };
  }

  const delM = cmd.match(/^(?:delete|remove|drop|discard|trash|cancel)\s+(.+)$/i);
  if (delM) {
    if (/\bgoal\b|\bhabit\b|\bmilestones?\b|\bsubtasks?\b/.test(m)) return null;
    let target = delM[1].replace(/^(?:the\s+|my\s+|a\s+)?tasks?\b[\s:,-]*/i, "").trim();
    target = target.replace(/\s+(?:task|permanently|now)\s*$/i, "").trim();
    let { task, ties } = findTask(target, tasks, false);
    if (!task) ({ task, ties } = findTask(m, tasks, false));
    if (ties.length) {
      return {
        reply: `Which task should I delete: ${ties
          .slice(0, 3)
          .map((t) => `**${t.title}**`)
          .join(", ")}?`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    if (!task) {
      return {
        reply: `I couldn't find a task matching “${target}”.`,
        chips: DEFAULT_CHIPS,
        mutations: [],
      };
    }
    return {
      reply: `Deleted task **${task.title}**.`,
      chips: DEFAULT_CHIPS,
      mutations: [{ type: "delete", id: task.id }],
    };
  }
  return null;
}

function handleTaskActions(
  cmd: string,
  m: string,
  now: Date,
  tasks: Task[]
): ActionOutput | null {
  return handleTaskStatus(cmd, m, tasks) ?? continueTaskActions(cmd, m, now, tasks);
}

/**
 * Parse a natural-language command into a Jarvis action (reply + mutations).
 * Returns null when the message isn't an imperative workspace action.
 */
export function handleAction(message: string, input: ActionInput): ActionOutput | null {
  const raw = normCmd(message);
  if (!raw) return null;
  const m = raw.toLowerCase();
  const now = input.now ?? new Date();
  const tasks = input.tasks ?? [];
  const events = input.events ?? [];
  const goals = input.goals ?? [];
  const habits = input.habits ?? [];
  const pinnedBlocks = input.pinnedBlocks ?? [];

  const handlers: (() => ActionOutput | null)[] = [
    () => handleTaskCreate(raw, m, now),
    () => handleSubtasks(raw, m, tasks),
    () => handleBreakdown(raw, tasks, now),
    () => handleGoalCreate(raw, now),
    () => handleHabitCreate(raw, m),
    () => handleEventCreate(raw, m, now),
    () => handleSettings(raw, m),
    () => handleNavigate(raw, m),
    () => handleSync(m),
    () => handlePin(raw, m, now, tasks, pinnedBlocks),
    () => handleGoalActions(raw, m, now, goals),
    () => handleHabitActions(raw, m, now, habits, tasks),
    () => handleEventActions(raw, m, now, events, tasks),
    () => handleTaskActions(raw, m, now, tasks),
  ];

  for (const handler of handlers) {
    try {
      const result = handler();
      if (result !== null) return result;
    } catch {
      // One malformed handler must not break the rest.
    }
  }
  return null;
}

export { CATEGORY_WORDS, PRIORITY_WORDS, DAY_RE };
