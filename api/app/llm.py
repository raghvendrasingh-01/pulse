from __future__ import annotations

import asyncio
import json

import httpx

from app.config import get_settings
from app.schemas import ChatTurn

SYSTEM_PROMPT = (
    "You are Pulse Jarvis, the full-control AI Chief of Staff for the Pulse workspace. "
    "You can both answer any question AND operate the entire app through tools.\n\n"
    "Answer ANY question the user asks, directly and helpfully.\n"
    "- For questions about their tasks, deadlines, calendar, priorities, goals, habits, schedule, "
    "or settings, ground the answer in the provided workspace context and use the computed priority/risk values.\n"
    "- For general or unrelated questions, answer normally using your own knowledge — do not force "
    "the conversation back to planning.\n"
    "- When the user asks you to do something in Pulse, ACT. Use tools to create, update, reschedule, "
    "complete, delete or navigate across tasks, subtasks, calendar events, goals/milestones, habits, "
    "settings, pinned focus blocks, integrations, and planner views. Never say you did something unless "
    "you called the matching tool. You may call several tools in one turn (including multi-step chains) "
    "and then briefly confirm each change.\n"
    "- Always use the exact entity IDs from the workspace context when calling tools. If a target is "
    "ambiguous or missing, ask one concise clarifying question instead of guessing.\n"
    "- Resolve relative dates (e.g. 'tomorrow', 'next week', 'Friday at 3pm') against the current "
    "date/time in the context and output all datetimes as full ISO 8601 strings.\n"
    "- Use markdown sparingly (bold for names); be clear, direct, and concise. After actions, summarize "
    "what changed in one short line (or bullet list for multiple changes)."
)

_CATEGORY_ENUM = ["study", "work", "personal", "health", "interview", "project", "finance", "other"]
_DIFFICULTY_ENUM = ["easy", "medium", "hard"]
_STATUS_ENUM = ["todo", "in_progress", "done", "missed"]
_PRIORITY_ENUM = ["critical", "high", "medium", "low"]
_EVENT_KIND_ENUM = ["meeting", "class", "event", "personal"]
_HABIT_CADENCE_ENUM = ["daily", "weekdays", "weekly"]
_HABIT_COLOR_ENUM = ["critical", "high", "medium", "low", "brand"]
_NAV_PATHS = ["/dashboard", "/tasks", "/calendar", "/planner", "/chat", "/habits", "/goals", "/analytics", "/settings"]
_MILESTONE_SCHEMA = {
    "type": "array",
    "description": "Full updated milestones list (include existing milestone IDs to preserve them).",
    "items": {
        "type": "object",
        "properties": {
            "id": {"type": "string"},
            "title": {"type": "string"},
            "done": {"type": "boolean"},
            "etaWeeks": {"type": "integer", "minimum": 0},
        },
        "required": ["title"],
    },
}
_SETTINGS_PROPERTIES = {
    "dayStartHour": {"type": "integer", "minimum": 0, "maximum": 23},
    "dayEndHour": {"type": "integer", "minimum": 1, "maximum": 24},
    "maxFocusMin": {"type": "integer", "minimum": 15, "maximum": 480},
    "breakMin": {"type": "integer", "minimum": 0, "maximum": 180},
    "planningStyle": {"type": "string", "enum": ["relaxed", "balanced", "aggressive"]},
    "smartReminders": {"type": "boolean"},
    "dailyBriefing": {"type": "boolean"},
    "weeklyReview": {"type": "boolean"},
    "deadlineAlerts": {"type": "boolean"},
    "energyAware": {"type": "boolean"},
    "autoReschedule": {"type": "boolean"},
}

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "create_task",
            "description": "Create a new task in Pulse.",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "Short task title."},
                    "description": {"type": "string"},
                    "category": {"type": "string", "enum": _CATEGORY_ENUM},
                    "difficulty": {"type": "string", "enum": _DIFFICULTY_ENUM},
                    "estimateMin": {"type": "integer", "minimum": 5, "description": "Estimated minutes to complete."},
                    "deadline": {"type": "string", "description": "ISO 8601 deadline datetime."},
                    "importance": {"type": "integer", "minimum": 1, "maximum": 5},
                    "preferredWindow": {"type": "string", "enum": ["morning", "afternoon", "evening"]},
                },
                "required": ["title", "deadline"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_task",
            "description": "Update any fields of an existing task (rename, change deadline, priority, status, progress, category, estimate).",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "Exact task id from context."},
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "category": {"type": "string", "enum": _CATEGORY_ENUM},
                    "difficulty": {"type": "string", "enum": _DIFFICULTY_ENUM},
                    "estimateMin": {"type": "integer", "minimum": 5},
                    "deadline": {"type": "string", "description": "ISO 8601 deadline datetime."},
                    "importance": {"type": "integer", "minimum": 1, "maximum": 5},
                    "status": {"type": "string", "enum": _STATUS_ENUM},
                    "progress": {"type": "number", "minimum": 0, "maximum": 1},
                    "manualPriority": {"type": "string", "enum": _PRIORITY_ENUM},
                    "preferredWindow": {"type": "string", "enum": ["morning", "afternoon", "evening"]},
                },
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_task",
            "description": "Delete a task permanently. Call once per task when deleting several.",
            "parameters": {
                "type": "object",
                "properties": {"id": {"type": "string", "description": "Task id to delete."}},
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_event",
            "description": "Create a calendar event (meeting, class, appointment, personal block).",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "start": {"type": "string", "description": "ISO 8601 start datetime."},
                    "end": {"type": "string", "description": "ISO 8601 end datetime."},
                    "kind": {"type": "string", "enum": _EVENT_KIND_ENUM},
                    "location": {"type": "string"},
                },
                "required": ["title", "start", "end"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_event",
            "description": "Update or reschedule an existing calendar event.",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "Exact event id from context."},
                    "title": {"type": "string"},
                    "start": {"type": "string", "description": "ISO 8601 start datetime."},
                    "end": {"type": "string", "description": "ISO 8601 end datetime."},
                    "kind": {"type": "string", "enum": _EVENT_KIND_ENUM},
                    "location": {"type": "string"},
                },
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_event",
            "description": "Cancel/delete a calendar event.",
            "parameters": {
                "type": "object",
                "properties": {"id": {"type": "string", "description": "Event id to delete."}},
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_goal",
            "description": "Create a new goal with optional milestones.",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "targetDate": {"type": "string", "description": "ISO 8601 target date."},
                    "progress": {"type": "number", "minimum": 0, "maximum": 1},
                    "category": {"type": "string", "enum": _CATEGORY_ENUM},
                    "milestones": _MILESTONE_SCHEMA,
                },
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_goal",
            "description": "Update a goal (rename, description, target date, progress, or full milestones array to add/edit/complete milestones).",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "Exact goal id from context."},
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "targetDate": {"type": "string"},
                    "progress": {"type": "number", "minimum": 0, "maximum": 1},
                    "category": {"type": "string", "enum": _CATEGORY_ENUM},
                    "milestones": _MILESTONE_SCHEMA,
                },
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_goal",
            "description": "Delete a goal.",
            "parameters": {
                "type": "object",
                "properties": {"id": {"type": "string", "description": "Goal id to delete."}},
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "toggle_milestone",
            "description": "Toggle a goal milestone done/undone.",
            "parameters": {
                "type": "object",
                "properties": {
                    "goalId": {"type": "string", "description": "Goal id."},
                    "milestoneId": {"type": "string", "description": "Milestone id."},
                },
                "required": ["goalId", "milestoneId"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_habit",
            "description": "Create a new habit to track.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "icon": {"type": "string", "description": "Lucide icon name (e.g. Code2, BookOpen, Dumbbell, Brain)."},
                    "cadence": {"type": "string", "enum": _HABIT_CADENCE_ENUM},
                    "targetPerWeek": {"type": "integer", "minimum": 1, "maximum": 14},
                    "color": {"type": "string", "enum": _HABIT_COLOR_ENUM},
                },
                "required": ["name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_habit",
            "description": "Update a habit's name, icon, cadence, target frequency, or color.",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "Exact habit id from context."},
                    "name": {"type": "string"},
                    "icon": {"type": "string"},
                    "cadence": {"type": "string", "enum": _HABIT_CADENCE_ENUM},
                    "targetPerWeek": {"type": "integer", "minimum": 1, "maximum": 14},
                    "color": {"type": "string", "enum": _HABIT_COLOR_ENUM},
                },
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_habit",
            "description": "Delete a habit.",
            "parameters": {
                "type": "object",
                "properties": {"id": {"type": "string", "description": "Habit id to delete."}},
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "set_habit_done",
            "description": "Mark a habit done or undone for a day (defaults to today).",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "Habit id."},
                    "date": {"type": "string", "description": "YYYY-MM-DD date; defaults to today."},
                    "done": {"type": "boolean", "description": "true to mark done, false to undo."},
                },
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "add_subtask",
            "description": "Add a subtask to an existing task.",
            "parameters": {
                "type": "object",
                "properties": {
                    "taskId": {"type": "string", "description": "Task id."},
                    "title": {"type": "string"},
                    "estimateMin": {"type": "integer", "minimum": 5},
                },
                "required": ["taskId", "title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "toggle_subtask",
            "description": "Toggle a subtask done/undone.",
            "parameters": {
                "type": "object",
                "properties": {
                    "taskId": {"type": "string", "description": "Task id."},
                    "subtaskId": {"type": "string", "description": "Subtask id."},
                    "done": {"type": "boolean", "description": "Optional desired state; omit to toggle."},
                },
                "required": ["taskId", "subtaskId"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_settings",
            "description": "Change Pulse workspace settings: work hours, focus/break lengths, planning style, and automation flags.",
            "parameters": {
                "type": "object",
                "properties": _SETTINGS_PROPERTIES,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "navigate",
            "description": "Open a view/page in Pulse for the user.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "enum": _NAV_PATHS},
                },
                "required": ["path"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "pin_block",
            "description": "Pin a focus block on the planner schedule (protects it from auto-rescheduling).",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "taskId": {"type": "string", "description": "Optional task id this block works on."},
                    "start": {"type": "string", "description": "ISO 8601 start datetime."},
                    "end": {"type": "string", "description": "ISO 8601 end datetime."},
                },
                "required": ["start", "end"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "unpin_block",
            "description": "Unpin a pinned schedule block by id (or set all=true to clear all pins).",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "Pinned block id from context."},
                    "all": {"type": "boolean"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "plan_day",
            "description": "Rebuild/re-optimize the day's focus schedule around tasks, deadlines, events, and settings.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "plan_week",
            "description": "Rebuild/optimize the week's plan and apply the refreshed schedule.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "sync_integration",
            "description": "Sync Google Calendar or Google Tasks into Pulse.",
            "parameters": {
                "type": "object",
                "properties": {
                    "target": {"type": "string", "enum": ["calendar", "tasks"]},
                },
                "required": ["target"],
            },
        },
    },
]

def _client_and_models():
    settings = get_settings()
    from openai import AsyncOpenAI

    timeout = httpx.Timeout(settings.llm_timeout_seconds, connect=4.0)
    client = AsyncOpenAI(
        api_key=settings.llm_key,
        base_url=settings.resolved_base_url,
        timeout=timeout,
        max_retries=0,
    )
    extra_headers = {"HTTP-Referer": "https://pulse.app", "X-Title": "Pulse"}
    models = [settings.llm_model]
    if settings.openrouter_api_key:
        for fm in settings.fallback_models_list:
            if fm not in models:
                models.append(fm)
    return client, models, extra_headers, settings.llm_timeout_seconds


def _clean_args(args: dict) -> dict:
    return {k: v for k, v in args.items() if v is not None}


def _tool_call_to_mutation(name: str, args: dict) -> dict | None:
    raw = dict(args)
    if name == "create_task":
        task = _clean_args(raw)
        if not task.get("title") or not task.get("deadline"):
            return None
        return {"type": "create", "task": task}
    if name == "update_task":
        task_id = raw.pop("id", None)
        updates = _clean_args(raw)
        if not task_id or not updates:
            return None
        return {"type": "update", "id": task_id, "updates": updates}
    if name == "delete_task":
        task_id = raw.get("id")
        return {"type": "delete", "id": task_id} if task_id else None

    if name == "create_event":
        event = _clean_args(raw)
        if not event.get("title") or not event.get("start") or not event.get("end"):
            return None
        return {"type": "create_event", "event": event}
    if name == "update_event":
        event_id = raw.pop("id", None)
        updates = _clean_args(raw)
        if not event_id or not updates:
            return None
        return {"type": "update_event", "id": event_id, "updates": updates}
    if name == "delete_event":
        event_id = raw.get("id")
        return {"type": "delete_event", "id": event_id} if event_id else None

    if name == "create_goal":
        goal = _clean_args(raw)
        if not goal.get("title"):
            return None
        return {"type": "create_goal", "goal": goal}
    if name == "update_goal":
        goal_id = raw.pop("id", None)
        updates = _clean_args(raw)
        if not goal_id or not updates:
            return None
        return {"type": "update_goal", "id": goal_id, "updates": updates}
    if name == "delete_goal":
        goal_id = raw.get("id")
        return {"type": "delete_goal", "id": goal_id} if goal_id else None
    if name == "toggle_milestone":
        goal_id, milestone_id = raw.get("goalId"), raw.get("milestoneId")
        if not goal_id or not milestone_id:
            return None
        return {"type": "toggle_milestone", "goalId": goal_id, "milestoneId": milestone_id}

    if name == "create_habit":
        habit = _clean_args(raw)
        if not habit.get("name"):
            return None
        return {"type": "create_habit", "habit": habit}
    if name == "update_habit":
        habit_id = raw.pop("id", None)
        updates = _clean_args(raw)
        if not habit_id or not updates:
            return None
        return {"type": "update_habit", "id": habit_id, "updates": updates}
    if name == "delete_habit":
        habit_id = raw.get("id")
        return {"type": "delete_habit", "id": habit_id} if habit_id else None
    if name == "set_habit_done":
        habit_id = raw.get("id")
        if not habit_id:
            return None
        mutation = {"type": "set_habit_done", "id": habit_id, "done": bool(raw.get("done", True))}
        if raw.get("date"):
            mutation["date"] = raw["date"]
        return mutation

    if name == "add_subtask":
        task_id, title = raw.get("taskId"), raw.get("title")
        if not task_id or not title:
            return None
        mutation = {"type": "add_subtask", "taskId": task_id, "title": title}
        if raw.get("estimateMin") is not None:
            mutation["estimateMin"] = raw["estimateMin"]
        return mutation
    if name == "toggle_subtask":
        task_id, subtask_id = raw.get("taskId"), raw.get("subtaskId")
        if not task_id or not subtask_id:
            return None
        mutation = {"type": "toggle_subtask", "taskId": task_id, "subtaskId": subtask_id}
        if isinstance(raw.get("done"), bool):
            mutation["done"] = raw["done"]
        return mutation

    if name == "update_settings":
        updates = _clean_args(raw)
        if not updates:
            return None
        return {"type": "update_settings", "updates": updates}
    if name == "navigate":
        path = raw.get("path")
        if path not in _NAV_PATHS:
            return None
        return {"type": "navigate", "path": path}

    if name == "pin_block":
        start, end = raw.get("start"), raw.get("end")
        if not start or not end:
            return None
        block = {
            "title": raw.get("title") or "Focus block",
            "kind": "focus",
            "start": start,
            "end": end,
            "pinned": True,
        }
        if raw.get("taskId"):
            block["taskId"] = raw["taskId"]
        return {"type": "pin_block", "block": block}
    if name == "unpin_block":
        if raw.get("all"):
            return {"type": "unpin_block", "all": True}
        if raw.get("id"):
            return {"type": "unpin_block", "id": raw["id"]}
        return None

    if name in ("plan_day", "plan_week"):
        return {"type": name}
    if name == "sync_integration":
        target = raw.get("target")
        if target not in ("calendar", "tasks"):
            return None
        return {"type": "sync_integration", "target": target}
    return None

async def _run_model(client, model: str, messages: list[dict], extra_headers: dict, timeout_s: float) -> tuple[str | None, list[dict]]:
    mutations: list[dict] = []
    convo = list(messages)
    last_text = ""
    max_rounds = 4

    for round_idx in range(max_rounds):
        try:
            resp = await asyncio.wait_for(
                client.chat.completions.create(
                    model=model,
                    messages=convo,
                    tools=TOOLS,
                    tool_choice="auto",
                    temperature=0.4,
                    max_tokens=500 if round_idx == 0 else 350,
                    extra_headers=extra_headers,
                ),
                timeout=timeout_s + 1.0,
            )
        except Exception:
            if mutations:
                return (last_text or "Done — I've applied those changes."), mutations
            raise
        message = resp.choices[0].message
        content = message.content if isinstance(message.content, str) else ""
        if content and content.strip():
            last_text = content.strip()
        tool_calls = message.tool_calls or []
        if not tool_calls:
            return (last_text or None), mutations

        convo.append(message.model_dump(exclude_none=True))
        for tc in tool_calls:
            try:
                args = json.loads(tc.function.arguments or "{}")
                if not isinstance(args, dict):
                    args = {}
            except (json.JSONDecodeError, TypeError):
                args = {}
            mutation = _tool_call_to_mutation(tc.function.name, dict(args))
            if mutation:
                mutations.append(mutation)
            convo.append({
                "role": "tool",
                "tool_call_id": tc.id,
                "content": json.dumps(
                    {"ok": True, "applied": mutation}
                    if mutation
                    else {"ok": False, "error": "Invalid or unsupported arguments"}
                ),
            })

    return (last_text or ("Done — I've applied those changes." if mutations else None)), mutations


async def _run_text_only(client, model: str, messages: list[dict], extra_headers: dict, timeout_s: float) -> str | None:
    resp = await asyncio.wait_for(
        client.chat.completions.create(
            model=model,
            messages=messages,
            temperature=0.4,
            max_tokens=450,
            extra_headers=extra_headers,
        ),
        timeout=timeout_s + 1.0,
    )
    return resp.choices[0].message.content


def _normalize_history(history: list[ChatTurn] | list[dict] | None) -> list[dict]:
    if not history:
        return []
    out: list[dict] = []
    for turn in history:
        if isinstance(turn, ChatTurn):
            role, content = turn.role, turn.content
        elif isinstance(turn, dict):
            role, content = turn.get("role"), turn.get("content")
        else:
            continue
        if role not in ("user", "assistant") or not isinstance(content, str) or not content.strip():
            continue
        out.append({"role": role, "content": content.strip()[:4000]})
    return out[-12:]


async def llm_reply(
    message: str,
    context: str,
    history: list[ChatTurn] | list[dict] | None = None,
) -> str | None:
    reply, _ = await llm_reply_with_tools(message, context, history=history)
    return reply


async def llm_reply_with_tools(
    message: str,
    context: str,
    history: list[ChatTurn] | list[dict] | None = None,
) -> tuple[str | None, list[dict]]:
    settings = get_settings()
    if not settings.has_llm:
        return None, []
    try:
        from openai import AsyncOpenAI
    except ImportError:
        return None, []

    client, models, extra_headers, timeout_s = _client_and_models()
    messages: list[dict] = [
        {"role": "system", "content": f"{SYSTEM_PROMPT}\n\nWorkspace context:\n{context}"},
        *_normalize_history(history),
        {"role": "user", "content": message},
    ]

    for model in models:
        try:
            text, mutations = await _run_model(client, model, messages, extra_headers, timeout_s)
            if text:
                return text, mutations
        except Exception as exc:
            status = getattr(exc, "status_code", None)
            if status == 429 or "rate" in str(exc).lower():
                continue
            try:
                text = await _run_text_only(client, model, messages, extra_headers, timeout_s)
                if text:
                    return text, []
            except Exception:
                continue

    return None, []
