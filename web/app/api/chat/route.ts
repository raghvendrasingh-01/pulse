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
import type { Mutation, Task } from "@/lib/types";
import { dateKey, formatDuration, formatTime } from "@/lib/utils";

const SYSTEM_PROMPT = `You are Pulse, an AI Chief of Staff and a capable general-purpose assistant.

Answer ANY question the user asks, directly and helpfully.
- For questions about their tasks, deadlines, calendar, priorities, goals, habits, or schedule, ground the answer in the provided workspace context and use the computed priority/risk values.
- For general or unrelated questions, answer normally using your own knowledge — do not force the conversation back to planning.
- When the user asks to add, change, reschedule, complete, or remove tasks, use the provided tools (create_task, update_task, delete_task) to do it — do not just describe the change. You may call several tools in one turn. After acting, briefly confirm what you did.
- Resolve relative dates (e.g. "tomorrow", "next week") against the current date/time in the context and output deadlines as full ISO 8601 datetimes.
- Use markdown sparingly (bold for task names); be clear, direct, and concise.`;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "create_task",
      description: "Create a new task for the user.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short task title." },
          description: { type: "string" },
          category: {
            type: "string",
            enum: ["study", "work", "personal", "health", "interview", "project", "finance", "other"],
          },
          difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
          estimateMin: { type: "integer", description: "Estimated minutes to complete." },
          deadline: { type: "string", description: "ISO 8601 datetime of the deadline." },
          importance: { type: "integer", minimum: 1, maximum: 5 },
        },
        required: ["title", "deadline"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task",
      description: "Update fields of an existing task, identified by its id.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "The id of the task to update." },
          title: { type: "string" },
          description: { type: "string" },
          category: {
            type: "string",
            enum: ["study", "work", "personal", "health", "interview", "project", "finance", "other"],
          },
          difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
          estimateMin: { type: "integer" },
          deadline: { type: "string", description: "ISO 8601 datetime." },
          importance: { type: "integer", minimum: 1, maximum: 5 },
          status: { type: "string", enum: ["todo", "in_progress", "done", "missed"] },
          progress: { type: "number", minimum: 0, maximum: 1 },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_task",
      description: "Delete a task, identified by its id.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "The id of the task to delete." },
        },
        required: ["id"],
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
    const sub = subtasks.length
      ? ` · subtasks ${subtasks.filter((s) => s.done).length}/${subtasks.length}`
      : "";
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
      const day = new Date(e.start).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      const loc = e.location ? ` · at ${e.location}` : "";
      return `- ${e.title} · ${day}, ${formatTime(e.start)}–${formatTime(e.end)}${loc}`;
    });
    lines.push(`\nCalendar events:\n${eventLines.join("\n")}`);
  } else {
    lines.push("\nCalendar: no upcoming events.");
  }

  const goals = input.goals ?? [];
  if (goals.length) {
    const goalLines = goals.slice(0, 10).map((g) => {
      const pct = Math.round(Math.max(0, Math.min(1, g.progress || 0)) * 100);
      const done = (g.milestones ?? []).filter((m) => m.done).length;
      const next = (g.milestones ?? []).find((m) => !m.done);
      return `- ${g.title} · ${pct}% complete · milestones ${done}/${g.milestones?.length ?? 0}${next ? ` · next: ${next.title}` : ""}${g.targetDate ? ` · target ${formatDateForContext(g.targetDate)}` : ""}`;
    });
    lines.push(`\nGoals:\n${goalLines.join("\n")}`);
  }

  const habits = input.habits ?? [];
  const todayKey = dateKey(now);
  if (habits.length) {
    const habitLines = habits.slice(0, 12).map((h) => {
      const doneToday = (h.completed ?? []).includes(todayKey);
      const recent = (h.completed ?? []).slice(-7).length;
      return `- ${h.name} · ${doneToday ? "done today" : "not done today"} · ${recent}/${h.targetPerWeek ?? 7} target per week`;
    });
    lines.push(`\nHabits:\n${habitLines.join("\n")}`);
  }

  const productivity = input.productivity ?? [];
  if (productivity.length) {
    const recent = productivity.slice(-7);
    const avg = Math.round(recent.reduce((s, d) => s + d.score, 0) / recent.length);
    lines.push(`\nProductivity (last ${recent.length} days): average score ${avg}/100.`);
  }

  return lines.join("\n");
}

function formatDateForContext(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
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

function toolCallToMutation(name: string, args: Record<string, unknown>): Mutation | null {
  if (name === "create_task") {
    const title = typeof args.title === "string" ? args.title.trim() : "";
    const deadline = typeof args.deadline === "string" ? args.deadline.trim() : "";
    if (!title || !deadline) return null;
    const task = { ...args, title, deadline } as unknown as Partial<Task> & {
      title: string;
      deadline: string;
    };
    return { type: "create", task };
  }
  if (name === "update_task") {
    const { id, ...updates } = args;
    if (typeof id !== "string" || !id) return null;
    return {
      type: "update",
      id,
      updates: updates as unknown as Partial<Task>,
    };
  }
  if (name === "delete_task") {
    const id = args.id;
    if (typeof id !== "string" || !id) return null;
    return { type: "delete", id };
  }
  return null;
}

async function callModel(
  apiKey: string,
  baseUrl: string,
  body: Record<string, unknown>
): Promise<ModelMessage | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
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

  const baseUrl = (
    process.env.LLM_BASE_URL?.trim().replace(/\/$/, "") ||
    (openrouterKey ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1")
  );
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

  const first = await callModel(apiKey, baseUrl, {
    model,
    messages,
    tools: TOOLS,
    tool_choice: "auto",
    temperature: 0.4,
    max_tokens: 500,
  });

  if (!first) {
    return NextResponse.json(local);
  }

  const firstText = typeof first.content === "string" ? first.content.trim() : "";
  const toolCalls = first.tool_calls ?? [];
  if (!toolCalls.length) {
    return NextResponse.json(
      firstText ? { ...local, reply: firstText, mutations: [] } : local
    );
  }

  const mutations: Mutation[] = [];
  const followup: ApiMessage[] = [
    ...messages,
    {
      role: "assistant",
      content: first.content ?? null,
      tool_calls: toolCalls,
    },
  ];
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
    followup.push({
      role: "tool",
      tool_call_id: tc.id,
      content: JSON.stringify({ ok: true }),
    });
  }

  const second = await callModel(apiKey, baseUrl, {
    model,
    messages: followup,
    temperature: 0.4,
    max_tokens: 400,
  });
  const secondText = typeof second?.content === "string" ? second.content.trim() : "";
  const reply =
    secondText ||
    firstText ||
    (mutations.length ? "Done — I've applied that update." : local.reply);

  return NextResponse.json({
    ...local,
    reply,
    mutations,
  } satisfies PlannerOutput);
}
