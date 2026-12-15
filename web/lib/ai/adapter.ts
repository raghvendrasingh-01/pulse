import {
  planFromMessage,
  analyzeTask,
  generateSchedule,
  type PlannerInput,
  type PlannerOutput,
  type TaskDraft,
  type TaskAnalysis,
  type ScheduleResult,
} from "@/lib/intelligence";
import type { CalendarEvent, Task, Subtask } from "@/lib/types";
import type { TokenGetter } from "@/lib/api-client";

const REMOTE_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
const USE_REMOTE = Boolean(REMOTE_BASE);

function think<T>(value: T, ms = 320): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

async function authHeaders(getToken?: TokenGetter | null): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (getToken) {
    try {
      const token = await getToken();
      if (token) headers["Authorization"] = `Bearer ${token}`;
    } catch {
      return headers;
    }
  }
  return headers;
}

export async function chatPlan(
  input: PlannerInput,
  getToken?: TokenGetter | null
): Promise<PlannerOutput> {
  // 1) Dedicated FastAPI backend when configured.
  if (USE_REMOTE && REMOTE_BASE) {
    try {
      const res = await fetch(`${REMOTE_BASE}/ai/chat`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify(input),
      });
      if (res.ok) return (await res.json()) as PlannerOutput;
    } catch {
      // Fall through to the Next.js AI route / local engine.
    }
  }
  // 2) Next.js server route — uses OpenRouter/OpenAI when a key is present and
  //    falls back to the same local engine otherwise.
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) return (await res.json()) as PlannerOutput;
  } catch {
    // Ignore and answer locally.
  }
  return think(planFromMessage(input));
}

export async function analyzeTaskRemote(
  draft: TaskDraft,
  events: CalendarEvent[],
  now: Date,
  getToken?: TokenGetter | null
): Promise<TaskAnalysis> {
  if (USE_REMOTE && REMOTE_BASE) {
    try {
      const res = await fetch(`${REMOTE_BASE}/ai/analyze`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({
          draft,
          events,
          now: now.toISOString(),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          priority: TaskAnalysis["priority"];
          risk: TaskAnalysis["risk"];
          adjustedEstimateMin: number;
          estimateDeltaPct: number;
          subtasks: Subtask[];
          bestSlotLabel?: string | null;
          bestSlotStart?: string | null;
          notes: string[];
        };
        const local = analyzeTask(draft, { events, now });
        return {
          priority: data.priority,
          risk: data.risk,
          adjustedEstimateMin: data.adjustedEstimateMin,
          estimateDeltaPct: data.estimateDeltaPct,
          subtasks: data.subtasks,
          bestSlot: data.bestSlotLabel
            ? { startIso: data.bestSlotStart ?? now.toISOString(), label: data.bestSlotLabel }
            : local.bestSlot,
          notes: data.notes,
        };
      }
    } catch {
      return analyzeTask(draft, { events, now });
    }
  }
  return analyzeTask(draft, { events, now });
}

export async function scheduleRemote(
  tasks: Task[],
  events: CalendarEvent[],
  now: Date,
  getToken?: TokenGetter | null
): Promise<ScheduleResult> {
  if (USE_REMOTE && REMOTE_BASE) {
    try {
      const res = await fetch(`${REMOTE_BASE}/ai/schedule`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({
          message: "schedule",
          tasks,
          events,
          now: now.toISOString(),
        }),
      });
      if (res.ok) {
        return (await res.json()) as ScheduleResult;
      }
    } catch {
      return generateSchedule({ tasks, events, now });
    }
  }
  return generateSchedule({ tasks, events, now });
}

export function aiMode(): "gpt" | "local" {
  return USE_REMOTE ? "gpt" : "local";
}
