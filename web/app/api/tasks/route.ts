import { NextResponse } from "next/server";
import { getGoogleAccessToken } from "@/lib/google-auth";
import type { Task, TaskStatus } from "@/lib/types";

const TASKS_BASE_URL = "https://tasks.googleapis.com/tasks/v1/lists/@default/tasks";
const TASKS_SCOPES = ["https://www.googleapis.com/auth/tasks"] as const;
const GTASK_PREFIX = "gtask-";

interface GoogleTaskItem {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status?: string;
}

interface TaskCreateBody {
  title?: string;
  description?: string;
  deadline?: string;
}

interface TaskPatchBody extends TaskCreateBody {
  id?: string;
  status?: TaskStatus;
}

function stripPrefix(id: string): string {
  return id.startsWith(GTASK_PREFIX) ? id.slice(GTASK_PREFIX.length) : id;
}

function mapGoogleTask(item: GoogleTaskItem): Task {
  const isDone = item.status === "completed";
  return {
    id: `${GTASK_PREFIX}${item.id}`,
    title: item.title || "Untitled Task",
    description: item.notes || "",
    category: "other",
    difficulty: "medium",
    estimateMin: 30,
    deadline: item.due
      ? new Date(item.due).toISOString()
      : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    status: isDone ? "done" : "todo",
    progress: isDone ? 1 : 0,
    subtasks: [],
    createdAt: new Date().toISOString(),
  };
}

function toGoogleDue(deadline?: string): string | undefined {
  if (!deadline) return undefined;
  const parsed = new Date(deadline);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function authErrorResponse(result: { status: number; error: string; needsReauth: boolean }) {
  return NextResponse.json(
    { error: result.error, needsReauth: result.needsReauth },
    { status: result.status }
  );
}

async function googleErrorResponse(res: Response, fallbackMessage: string) {
  const details = await res.text();
  const needsReauth = res.status === 401 || res.status === 403;
  return NextResponse.json(
    {
      error: needsReauth
        ? "Google Tasks authorization expired or lacks permissions. Please reconnect Google."
        : fallbackMessage,
      details,
      ...(needsReauth ? { needsReauth: true } : {}),
    },
    { status: res.status }
  );
}

export async function GET(req: Request) {
  const authResult = await getGoogleAccessToken(TASKS_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  try {
    const { searchParams } = new URL(req.url);
    const showCompleted = searchParams.get("showCompleted") === "false" ? "false" : "true";
    const query = new URLSearchParams({
      showCompleted,
      showHidden: "false",
    });

    const tasksRes = await fetch(`${TASKS_BASE_URL}?${query.toString()}`, {
      headers: { Authorization: `Bearer ${authResult.token}` },
      cache: "no-store",
    });

    if (!tasksRes.ok) {
      return googleErrorResponse(tasksRes, "Failed to fetch tasks from Google");
    }

    const data = (await tasksRes.json()) as { items?: GoogleTaskItem[] };
    const tasks = (data.items ?? []).map(mapGoogleTask);
    return NextResponse.json({ tasks });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Google Tasks sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authResult = await getGoogleAccessToken(TASKS_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  let body: TaskCreateBody;
  try {
    body = (await req.json()) as TaskCreateBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const title = body.title?.trim();
  if (!title) {
    return NextResponse.json({ error: "Field 'title' is required." }, { status: 400 });
  }

  const payload: Record<string, unknown> = { title };
  if (typeof body.description === "string") payload.notes = body.description;
  const due = toGoogleDue(body.deadline);
  if (due) payload.due = due;

  try {
    const tasksRes = await fetch(TASKS_BASE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authResult.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!tasksRes.ok) {
      return googleErrorResponse(tasksRes, "Failed to create Google Task");
    }

    const created = (await tasksRes.json()) as GoogleTaskItem;
    return NextResponse.json({ task: mapGoogleTask(created) }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create Google Task";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const authResult = await getGoogleAccessToken(TASKS_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  let body: TaskPatchBody;
  try {
    body = (await req.json()) as TaskPatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawId = body.id?.trim();
  const googleTaskId = rawId ? stripPrefix(rawId) : "";
  if (!googleTaskId) {
    return NextResponse.json({ error: "Field 'id' is required." }, { status: 400 });
  }

  const payload: Record<string, unknown> = {};
  if (typeof body.title === "string") payload.title = body.title;
  if (typeof body.description === "string") payload.notes = body.description;
  if (body.deadline !== undefined) {
    const due = toGoogleDue(body.deadline);
    if (due) payload.due = due;
  }
  if (body.status !== undefined) {
    if (body.status === "done") {
      payload.status = "completed";
    } else {
      payload.status = "needsAction";
      payload.completed = null;
    }
  }

  if (Object.keys(payload).length === 0) {
    return NextResponse.json({ error: "No updatable fields provided." }, { status: 400 });
  }

  try {
    const tasksRes = await fetch(`${TASKS_BASE_URL}/${encodeURIComponent(googleTaskId)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${authResult.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!tasksRes.ok) {
      return googleErrorResponse(tasksRes, "Failed to update Google Task");
    }

    const updated = (await tasksRes.json()) as GoogleTaskItem;
    return NextResponse.json({ task: mapGoogleTask(updated) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update Google Task";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authResult = await getGoogleAccessToken(TASKS_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  const { searchParams } = new URL(req.url);
  let rawId = searchParams.get("id")?.trim() ?? "";

  if (!rawId) {
    try {
      const body = (await req.json()) as { id?: string };
      rawId = body.id?.trim() ?? "";
    } catch {
      // Missing or non-JSON body handled below.
    }
  }

  const googleTaskId = rawId ? stripPrefix(rawId) : "";
  if (!googleTaskId) {
    return NextResponse.json({ error: "Task 'id' is required." }, { status: 400 });
  }

  try {
    const tasksRes = await fetch(`${TASKS_BASE_URL}/${encodeURIComponent(googleTaskId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${authResult.token}` },
    });

    if (!tasksRes.ok) {
      return googleErrorResponse(tasksRes, "Failed to delete Google Task");
    }

    return NextResponse.json({ deleted: true, id: rawId });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete Google Task";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
