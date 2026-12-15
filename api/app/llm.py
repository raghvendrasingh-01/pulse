from __future__ import annotations

import asyncio
import json

import httpx

from app.config import get_settings
from app.schemas import ChatTurn

SYSTEM_PROMPT = (
    "You are Pulse, an AI Chief of Staff and a capable general-purpose assistant.\n\n"
    "Answer ANY question the user asks, directly and helpfully.\n"
    "- For questions about their tasks, deadlines, calendar, priorities, goals, habits, or schedule, "
    "ground the answer in the provided workspace context and use the computed priority/risk values.\n"
    "- For general or unrelated questions, answer normally using your own knowledge — do not force "
    "the conversation back to planning.\n"
    "- When the user asks to add, change, reschedule, complete, or remove tasks, use the provided "
    "tools (create_task, update_task, delete_task) to do it — do not just describe the change. "
    "You may call several tools in one turn. After acting, briefly confirm what you did.\n"
    "- Resolve relative dates (e.g. 'tomorrow', 'next week') against the current date/time in the "
    "context and output deadlines as full ISO 8601 datetimes.\n"
    "- Use markdown sparingly (bold for task names); be clear, direct, and concise."
)

_CATEGORY_ENUM = ["study", "work", "personal", "health", "interview", "project", "finance", "other"]
_DIFFICULTY_ENUM = ["easy", "medium", "hard"]
_STATUS_ENUM = ["todo", "in_progress", "done", "missed"]

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "create_task",
            "description": "Create a new task for the user.",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "Short task title."},
                    "description": {"type": "string"},
                    "category": {"type": "string", "enum": _CATEGORY_ENUM},
                    "difficulty": {"type": "string", "enum": _DIFFICULTY_ENUM},
                    "estimateMin": {"type": "integer", "description": "Estimated minutes to complete."},
                    "deadline": {"type": "string", "description": "ISO 8601 datetime of the deadline."},
                    "importance": {"type": "integer", "minimum": 1, "maximum": 5},
                },
                "required": ["title", "deadline"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_task",
            "description": "Update fields of an existing task, identified by its id.",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "The id of the task to update."},
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "category": {"type": "string", "enum": _CATEGORY_ENUM},
                    "difficulty": {"type": "string", "enum": _DIFFICULTY_ENUM},
                    "estimateMin": {"type": "integer"},
                    "deadline": {"type": "string", "description": "ISO 8601 datetime."},
                    "importance": {"type": "integer", "minimum": 1, "maximum": 5},
                    "status": {"type": "string", "enum": _STATUS_ENUM},
                    "progress": {"type": "number", "minimum": 0, "maximum": 1},
                },
                "required": ["id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_task",
            "description": "Delete a task, identified by its id.",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "The id of the task to delete."},
                },
                "required": ["id"],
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


def _tool_call_to_mutation(name: str, args: dict) -> dict | None:
    if name == "create_task":
        return {"type": "create", "task": args}
    if name == "update_task":
        task_id = args.pop("id", None)
        if not task_id:
            return None
        return {"type": "update", "id": task_id, "updates": args}
    if name == "delete_task":
        task_id = args.get("id")
        if not task_id:
            return None
        return {"type": "delete", "id": task_id}
    return None


async def _run_model(client, model: str, messages: list[dict], extra_headers: dict, timeout_s: float) -> tuple[str | None, list[dict]]:
    first = await asyncio.wait_for(
        client.chat.completions.create(
            model=model,
            messages=messages,
            tools=TOOLS,
            tool_choice="auto",
            temperature=0.4,
            max_tokens=500,
            extra_headers=extra_headers,
        ),
        timeout=timeout_s + 1.0,
    )
    choice = first.choices[0]
    tool_calls = choice.message.tool_calls or []

    if not tool_calls:
        return choice.message.content, []

    mutations: list[dict] = []
    followup = list(messages)
    followup.append(choice.message.model_dump(exclude_none=True))
    for tc in tool_calls:
        try:
            args = json.loads(tc.function.arguments or "{}")
        except json.JSONDecodeError:
            args = {}
        mutation = _tool_call_to_mutation(tc.function.name, dict(args))
        if mutation:
            mutations.append(mutation)
        followup.append({
            "role": "tool",
            "tool_call_id": tc.id,
            "content": json.dumps({"ok": True}),
        })

    second = await asyncio.wait_for(
        client.chat.completions.create(
            model=model,
            messages=followup,
            temperature=0.4,
            max_tokens=400,
            extra_headers=extra_headers,
        ),
        timeout=timeout_s + 1.0,
    )
    return second.choices[0].message.content, mutations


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
