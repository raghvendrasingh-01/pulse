"""Conversation brain (Python port of web/lib/intelligence/planner.ts).

When an LLM key is configured, the LLM answers arbitrary questions. This
module is the offline fallback and the source of contextual chips/schedules:
it understands planning commands, task/calendar/goal/habit lookups, deadline
risk, productivity summaries, calculations, and general workspace questions
instead of forcing every message into a handful of canned replies.
"""
from __future__ import annotations

import ast
import math
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

from app.schemas import (
    Task,
    CalendarEvent,
    ChatTurn,
    UserGoal,
    UserHabit,
    ProductivityDay,
)
from app.intelligence.priority import (
    clamp,
    compute_priority,
    ensure_aware,
    format_date,
    format_duration,
    format_time,
    hours_until,
    js_num,
    js_round,
    work_remaining_min,
)
from app.intelligence.risk import compute_risk
from app.intelligence.actions import handle_action
from app.intelligence.scheduler import generate_schedule, generate_range
from app.intelligence.insights import (
    compute_productivity_score,
    detect_overload,
    generate_briefing,
)

DAY = timedelta(days=1)

STOP_WORDS = {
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
}

_WEEKDAYS_LONG = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
_WEEKDAYS_SHORT = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
_MONTHS_SHORT = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def _words(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9\s'-]", " ", text.lower())
    return [w for w in cleaned.split() if w]


def _fmt_date_short(dt: datetime) -> str:
    dt = ensure_aware(dt)
    return f"{_WEEKDAYS_SHORT[dt.weekday()]}, {_MONTHS_SHORT[dt.month - 1]} {dt.day}"


def _fmt_time(dt: datetime) -> str:
    return format_time(ensure_aware(dt))


def _date_key(dt: datetime) -> str:
    return ensure_aware(dt).date().isoformat()


def _ranked(tasks: list[Task], now: datetime):
    open_tasks = [t for t in tasks if t.status not in ("done", "missed")]
    return sorted(((t, compute_priority(t, now)) for t in open_tasks), key=lambda x: -x[1].score)


def _is_planning_command(m: str) -> bool:
    if not re.search(r"\b(plan|schedule|organi[sz]e|reschedul\w*|block out|map out|re-?plan)\b", m):
        return False
    if re.match(r"^(what|what's|whats|show|tell|list|how|why|when|who|which|is|are|do|does|did)\b", m):
        if not re.match(r"^(can|could|would|will)\s+you\b", m):
            return False
    return True


def _is_day_overview_query(m: str) -> bool:
    if not re.search(
        r"^(show( me)?|give me|walk me through|what('s| is)|what does)\b.*\b(my|the)?\s*(day|schedule|timeline)\b",
        m,
    ):
        return False
    return not re.search(r"summar\w*|brief\w*|overview|how am i doing|productivity", m)


def _due_text(deadline: datetime, now: datetime) -> str:
    h = hours_until(deadline, now)
    stamp = f"{_fmt_date_short(deadline)} at {_fmt_time(deadline)}"
    if h < 0:
        over = abs(h)
        rel = f"{js_round(over)}h overdue" if over < 24 else f"{js_round(over / 24)}d overdue"
        return f"{stamp} ({rel})"
    if h < 24:
        return f"{stamp} (in {max(0, js_round(h))}h)"
    return f"{stamp} (in {js_round(h / 24)}d)"


def _status_label(status: str) -> str:
    return "in progress" if status == "in_progress" else status


def _greeting_or_help(m: str, now: datetime, has_workspace: bool) -> Optional[dict]:
    base_chips = [
        "What's due today?",
        "Plan my week",
        "What should I work on now?",
        "Summarize my priorities",
    ]
    if re.match(r"^(hi|hello|hey|yo|sup|good (morning|afternoon|evening))\b", m) and len(_words(m)) <= 6:
        hour = now.hour
        part = "morning" if hour < 12 else "afternoon" if hour < 18 else "evening"
        return {
            "reply": (
                f"Good {part}! I'm Pulse — ask me anything about your tasks, deadlines, calendar, goals, habits, or schedule"
                f"{'' if has_workspace else ' (once you add some tasks)'}, or ask a general question. What can I help with?"
            ),
            "chips": base_chips,
        }
    if re.match(r"^(help|what can you do|how can you help|who are you|what are you)\b", m):
        return {
            "reply": (
                "I'm Pulse Jarvis, your AI Chief of Staff. Ask me anything or tell me what to do in plain language — for example:\n\n"
                '- **Your workspace:** "What\'s due tomorrow?", "When is my interview?", "What\'s on my calendar?", '
                '"How many tasks are open?", "What are my goals?", "How am I doing?"\n'
                '- **Control Pulse:** "Add a task to prep my interview tomorrow at 5pm", "Mark Prepare interview done", '
                '"Reschedule Standup to 9:30am", "Start a daily habit to read", "Set goal Launch product progress to 80%", '
                '"Pin a focus block tomorrow from 3pm to 5pm", "Set my work hours to 9am to 6pm", "Open my calendar"\n'
                '- **Planning:** "Plan my day", "Plan my week", "What should I work on right now?", "Am I going to miss any deadlines?"\n'
                "- **General questions:** I can answer those too when an LLM key is configured; in offline mode I can still do quick calculations and date/time questions."
            ),
            "chips": base_chips,
        }
    if re.match(r"^(thanks|thank you|thx)\b", m):
        return {
            "reply": "You're welcome. Want me to look at your next deadline or reshape your day?",
            "chips": ["What's next?", "Plan my day", "Show risks"],
        }
    return None


def _find_mentioned_task(message: str, tasks: list[Task]) -> Optional[Task]:
    m = message.lower()
    exact = sorted(
        (t for t in tasks if len(t.title) >= 4 and t.title.lower() in m),
        key=lambda t: -len(t.title),
    )
    if exact:
        return exact[0]

    q_tokens = [w for w in _words(message) if len(w) >= 3 and w not in STOP_WORDS]
    if not q_tokens:
        return None
    best: Optional[tuple[Task, int]] = None
    for t in tasks:
        t_tokens = [w for w in _words(t.title) if w not in STOP_WORDS]
        if not t_tokens:
            continue
        score = 0
        for q in q_tokens:
            if any(tt == q or (len(q) >= 4 and tt.startswith(q)) for tt in t_tokens):
                score += 1
        if score == 0:
            continue
        if best is None or score > best[1]:
            best = (t, score)
    return best[0] if best else None


def _find_task_from_history(history: list[ChatTurn], tasks: list[Task]) -> Optional[Task]:
    for turn in reversed(history):
        content = turn.content.lower()
        exact = sorted(
            (t for t in tasks if len(t.title) >= 4 and t.title.lower() in content),
            key=lambda t: -len(t.title),
        )
        if exact:
            return exact[0]
    return None


def _answer_task(task: Task, m: str, now: datetime, events: list[CalendarEvent]) -> dict:
    p = compute_priority(task, now)
    r = compute_risk(task, now, events)
    remaining = work_remaining_min(task)
    pct = int(js_round(clamp(task.progress) * 100))
    when = _due_text(task.deadline, now)
    status = _status_label(task.status)
    is_done = task.status == "done"

    if re.search(r"\b(subtask|subtasks|steps|breakdown|break down)\b", m):
        subtasks = task.subtasks or []
        if not subtasks:
            reply = f"**{task.title}** doesn't have any subtasks yet. Open the task and use **Break down** to generate a step-by-step plan."
        else:
            lines = "\n".join(
                f"- {'✓' if s.done else '○'} {s.title}{f' ({format_duration(s.estimate_min)})' if s.estimate_min else ''}"
                for s in subtasks
            )
            done_count = sum(1 for s in subtasks if s.done)
            reply = f"**{task.title}** has {done_count}/{len(subtasks)} subtasks done:\n\n{lines}"
        chips = ["What's its status?", "When is it due?", "Show risks"]
    elif re.search(r"\b(when|deadline|due|how long|time left)\b", m):
        state = "already completed" if is_done else f"{status} at {pct}%"
        reply = (
            f"**{task.title}** is due **{when}**. It's {state}, and the priority engine rates it "
            f"**{p.priority}** ({js_num(p.score)}/100).\n\n{r.message}"
        )
        chips = ["What should I do now?", "What's at risk?", "Plan my day"]
    elif re.search(r"\b(status|progress|how much|left|remaining|unfinished|completed)\b", m):
        if is_done:
            reply = f"**{task.title}** is **completed** (100%). {r.message}"
        else:
            reply = (
                f"**{task.title}** is **{status}** at **{pct}%** — about {format_duration(remaining)} of work remains. "
                f"It's due {when} and is **{p.priority}** priority.\n\n{r.message}"
            )
        chips = ["When is it due?", "What's at risk?", "What should I do now?"]
    elif re.search(r"\b(why|priority|critical|urgent|important)\b", m):
        reply = (
            f"**{task.title}** is **{p.priority} priority** ({js_num(p.score)}/100). {p.reason}\n\n{r.message}"
        )
        chips = ["What's most urgent?", "Show all risks", "Plan my day"]
    elif re.search(r"\b(risks?|miss|late|behind|slip)\b", m):
        reply = f"**{task.title}** has a **{js_num(r.risk)}% miss risk** ({r.level}). {r.message} {r.recommendation}"
        chips = ["What should I do now?", "Plan my day", "Show all risks"]
    else:
        desc = f"\n\n{task.description}" if task.description else ""
        state = "completed" if is_done else f"{status} ({pct}%)"
        reply = (
            f"**{task.title}** — {task.category} · {task.difficulty}{desc}\n\n"
            f"Due **{when}** · {state} · about {format_duration(remaining)} left · "
            f"**{p.priority} priority** ({js_num(p.score)}/100).\n\n{r.message}"
        )
        chips = ["When is it due?", "What should I do now?", "Show my other tasks"]
    return {"reply": reply, "chips": chips}


def _task_line(task: Task, now: datetime, events: list[CalendarEvent]) -> str:
    if task.status == "done":
        return f"- **{task.title}** — completed (was due {_fmt_date_short(task.deadline)} at {_fmt_time(task.deadline)})"
    if task.status == "missed":
        return f"- **{task.title}** — missed (was due {_fmt_date_short(task.deadline)} at {_fmt_time(task.deadline)})"
    p = compute_priority(task, now)
    r = compute_risk(task, now, events)
    pct = int(js_round(clamp(task.progress) * 100))
    done_part = f" · {pct}% done" if pct > 0 else ""
    return (
        f"- **{task.title}** — due {_due_text(task.deadline, now)} · {p.priority} priority · "
        f"{js_num(r.risk)}% miss risk{done_part}"
    )


def _detect_time_filter(m: str) -> Optional[str]:
    if re.search(r"\b(overdue|past due|late)\b", m):
        return "overdue"
    if re.search(r"\btomorrow\b", m):
        return "tomorrow"
    if re.search(r"\btoday\b", m):
        return "today"
    if re.search(r"\b(this week|next week|next 7 days|within 7 days|7 days|weekly)\b", m) or re.search(r"\bweek\b", m):
        return "week"
    if re.search(r"\b(upcoming|future)\b", m):
        return "upcoming"
    return None


def _detect_category(m: str) -> Optional[str]:
    for cat in ("study", "personal", "health", "interview", "project", "finance"):
        if re.search(rf"\b{cat}\b", m):
            return cat
    if re.search(r"\bwork (tasks?|items?|deadlines?|stuff)\b", m):
        return "work"
    return None


def _answer_task_query(m: str, tasks: list[Task], events: list[CalendarEvent], now: datetime) -> Optional[dict]:
    task_keywords = bool(
        re.search(
            r"\b(task|tasks|todo|to-do|due|deadline|deadlines|overdue|completed|done|finished|in[ -]?progress|pending|open|unfinished|missed|how many|count|number of)\b",
            m,
        )
        or re.search(r"\b(show|list|what|which|do i have|any)\b.*\b(left|remaining|on my plate)\b", m)
    )
    time_filter = _detect_time_filter(m)
    category = _detect_category(m)
    is_count = bool(re.search(r"\b(how many|count|number of)\b", m))

    if re.search(r"\b(next|soonest|closest|first)\s+(deadline|due)\b", m) or re.search(
        r"\bwhen is my next deadline\b", m
    ):
        open_tasks = sorted(
            (t for t in tasks if t.status not in ("done", "missed")),
            key=lambda t: ensure_aware(t.deadline),
        )
        if not open_tasks:
            return {
                "reply": "You have no open deadlines right now — your plate is clear.",
                "chips": ["How many tasks do I have?", "Plan my day", "What are my goals?"],
            }
        t = open_tasks[0]
        r = compute_risk(t, now, events)
        return {
            "reply": f"Your next deadline is **{t.title}** — due **{_due_text(t.deadline, now)}**.\n\n{r.message}",
            "chips": ["What should I work on now?", "Show all deadlines", "Show risks"],
        }

    category_hint = bool(category) and bool(
        re.search(
            r"\b(when|what|whats|what's|how|show|list|find|any|which|check|tell|about|status|next)\b",
            m,
        )
    )
    if not task_keywords and not is_count and not category_hint:
        return None

    status_filter = "open"
    if re.search(r"\bmissed\b", m):
        status_filter = "missed"
    elif re.search(r"\b(completed|finished|done)\b", m) and not re.search(r"\b(not done|unfinished|incomplete)\b", m):
        status_filter = "done"
    elif re.search(r"\b(in[ -]?progress|started|working on)\b", m):
        status_filter = "in_progress"
    elif re.search(r"\ball\b", m):
        status_filter = "all"

    items = list(tasks)
    if status_filter == "open":
        items = [t for t in items if t.status not in ("done", "missed")]
    elif status_filter in ("done", "missed", "in_progress"):
        items = [t for t in items if t.status == status_filter]
    if category:
        items = [t for t in items if t.category.lower() == category]
    if status_filter == "open" and re.search(r"\b(overdue|past due|late)\b", m):
        items = [t for t in items if ensure_aware(t.deadline) < now]

    today_key = now.date().isoformat()
    tomorrow = now + DAY
    tomorrow_key = tomorrow.date().isoformat()
    start_of_today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    if status_filter == "open" and time_filter and time_filter != "overdue":
        filtered = []
        for t in items:
            d = ensure_aware(t.deadline)
            if time_filter == "today" and d.date().isoformat() == today_key:
                filtered.append(t)
            elif time_filter == "tomorrow" and d.date().isoformat() == tomorrow_key:
                filtered.append(t)
            elif time_filter == "week" and start_of_today <= d <= now + timedelta(days=7):
                filtered.append(t)
            elif time_filter == "upcoming" and d >= now:
                filtered.append(t)
        items = filtered

    count = len(items)
    noun = "task" if count == 1 else "tasks"
    label_bits: list[str] = []
    if time_filter == "overdue":
        label_bits.append("overdue")
    if time_filter == "today":
        label_bits.append("due today")
    if time_filter == "tomorrow":
        label_bits.append("due tomorrow")
    if time_filter == "week":
        label_bits.append("due in the next 7 days")
    if time_filter == "upcoming":
        label_bits.append("upcoming")
    if status_filter == "done":
        label_bits.append("completed")
    if status_filter == "missed":
        label_bits.append("missed")
    if status_filter == "in_progress":
        label_bits.append("in progress")
    if status_filter == "open" and not label_bits:
        label_bits.append("open")
    if category:
        label_bits.append(f"in {category}")
    label = " ".join(label_bits)

    if is_count and status_filter == "open" and not time_filter and not category:
        open_tasks = [t for t in tasks if t.status not in ("done", "missed")]
        in_progress = sum(1 for t in open_tasks if t.status == "in_progress")
        overdue = sum(1 for t in open_tasks if ensure_aware(t.deadline) < now)
        done = sum(1 for t in tasks if t.status == "done")
        missed = sum(1 for t in tasks if t.status == "missed")
        missed_part = f", {missed} missed" if missed else ""
        return {
            "reply": (
                f"You have **{len(open_tasks)} open {'task' if len(open_tasks) == 1 else 'tasks'}** "
                f"({in_progress} in progress, {overdue} overdue) and **{done} completed**{missed_part}."
            ),
            "chips": ["What's due today?", "What should I work on now?", "Show all tasks"],
        }

    if is_count:
        detail = ""
        if count > 0:
            detail = "\n\n" + "\n".join(_task_line(t, now, events) for t in items[:5])
        return {
            "reply": f"You have **{count} {label} {noun}**.{detail}",
            "chips": ["What's due today?", "Show all tasks", "Plan my day"],
        }

    if not count:
        if time_filter == "overdue":
            empty = "Nothing is overdue — nicely done."
        elif time_filter == "today":
            empty = "You have nothing due today."
        elif time_filter == "tomorrow":
            empty = "Nothing is due tomorrow."
        elif time_filter == "week":
            empty = "Nothing is due in the next 7 days."
        elif status_filter == "done":
            empty = "You haven't completed any tasks yet."
        elif status_filter == "in_progress":
            empty = "No tasks are in progress right now."
        else:
            empty = "You have no open tasks — your plate is clear."
        return {"reply": empty, "chips": ["What are my goals?", "Plan my week", "Summarize my priorities"]}

    if time_filter or status_filter in ("done", "missed"):
        sorted_items = sorted(items, key=lambda t: ensure_aware(t.deadline))
    else:
        sorted_items = sorted(items, key=lambda t: -compute_priority(t, now).score)
    shown = sorted_items[:6]
    more = f"\n\n…and {len(sorted_items) - len(shown)} more." if len(sorted_items) > len(shown) else ""
    intro = f"Here are your open tasks ({count}):" if label == "open" else f"Here's what's {label} ({count}):"
    return {
        "reply": f"{intro}\n\n" + "\n".join(_task_line(t, now, events) for t in shown) + more,
        "chips": ["What should I work on now?", "Show risks", "Plan my week"],
    }


def _event_date_label(dt: datetime, now: datetime) -> str:
    d = ensure_aware(dt)
    if _date_key(d) == _date_key(now):
        return "Today"
    if _date_key(d) == _date_key(now + DAY):
        return "Tomorrow"
    return _fmt_date_short(d)


def _parse_slot(m: str, now: datetime) -> Optional[tuple[datetime, datetime, Optional[str]]]:
    match = re.search(r"\b(?:at|around|by|from)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b", m) or re.search(
        r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", m
    )
    if not match:
        return None
    hour = int(match.group(1))
    minute = int(match.group(2) or 0)
    mer = match.group(3)
    if hour > 23 or minute > 59:
        return None
    if mer == "pm" and hour < 12:
        hour += 12
    if mer == "am" and hour == 12:
        hour = 0
    if not mer and 1 <= hour <= 7:
        hour += 12
    duration = 60.0
    dur_match = re.search(r"\bfor\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b", m)
    if dur_match:
        n = float(dur_match.group(1))
        duration = n * 60 if re.match(r"^(hour|hr|h)", dur_match.group(2)) else n
    start = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if re.search(r"\btomorrow\b", m):
        start += DAY
    note = None
    if start < now:
        start += DAY
        note = f"{_fmt_time(start)} today has already passed"
    end = start + timedelta(minutes=duration)
    return start, end, note


def _free_windows_today(now: datetime, events: list[CalendarEvent]) -> list[tuple[datetime, datetime]]:
    day_start = now.replace(hour=8, minute=0, second=0, microsecond=0)
    day_end = now.replace(hour=22, minute=0, second=0, microsecond=0)
    cursor = max(now, day_start)
    if cursor >= day_end:
        return []
    busy = sorted(
        ((ensure_aware(e.start), ensure_aware(e.end)) for e in events if _date_key(e.start) == _date_key(now)),
        key=lambda x: x[0],
    )
    windows: list[tuple[datetime, datetime]] = []
    for s, e in busy:
        if s > cursor:
            windows.append((cursor, min(s, day_end)))
        cursor = max(cursor, e)
        if cursor >= day_end:
            break
    if cursor < day_end:
        windows.append((cursor, day_end))
    out = [w for w in windows if (w[1] - w[0]).total_seconds() / 60 >= 30]
    return out[:4]


def _answer_calendar(m: str, events: list[CalendarEvent], now: datetime) -> Optional[dict]:
    if not re.search(
        r"\b(calendar|meeting|meetings|event|events|appointment|appointments|agenda|standup|free|available|busy)\b",
        m,
    ):
        return None
    sorted_events = sorted(events, key=lambda e: ensure_aware(e.start))

    if re.search(r"\b(free|available|busy|time at|open at)\b", m) and re.search(
        r"\b(at|around|by|from|\d{1,2}(:\d{2})?\s*(am|pm))\b", m
    ):
        slot = _parse_slot(m, now)
        if slot:
            start, end, note = slot
            conflicts = [
                e
                for e in events
                if ensure_aware(e.start) < end and ensure_aware(e.end) > start
            ]
            label = _fmt_time(start)
            prefix = ""
            if note:
                prefix = f"{note} — checking {_event_date_label(start, now).lower()} instead. "
            if conflicts:
                listed = ", ".join(
                    f"**{e.title}** ({_fmt_time(e.start)}–{_fmt_time(e.end)})" for e in conflicts
                )
                return {
                    "reply": f"{prefix}You're busy at {label}: {listed}.",
                    "chips": ["What's my calendar today?", "Plan my day", "When am I free?"],
                }
            return {
                "reply": f"{prefix}You're free at {label} — no events on your calendar in that window.",
                "chips": ["What's my calendar today?", "Plan my day", "What should I work on now?"],
            }

    if re.search(r"\b(when am i free|free time|when am i available|open slots?)\b", m) and not re.search(
        r"\b(at|around|by|from)\b", m
    ):
        windows = _free_windows_today(now, events)
        today_meetings = sum(1 for e in events if _date_key(e.start) == _date_key(now))
        if not windows:
            return {
                "reply": "I don't see a free 30-minute window left today in your 8 AM–10 PM working day. Want me to look at tomorrow?",
                "chips": ["What's my calendar tomorrow?", "Plan my day", "Show risks"],
            }
        lines = "\n".join(f"- **{_fmt_time(s)}–{_fmt_time(e)}**" for s, e in windows)
        if today_meetings:
            intro = f"Around your {today_meetings} event{'s' if today_meetings != 1 else ''} today, these are your free windows:"
        else:
            intro = "Your calendar is clear today — these are your free windows:"
        return {
            "reply": f"{intro}\n\n{lines}",
            "chips": ["What's on my calendar?", "Plan my day", "What should I work on now?"],
        }

    if re.search(r"\b(next|upcoming)\b.*\b(meeting|event|appointment|call|class)\b", m):
        next_ev = next((e for e in sorted_events if ensure_aware(e.end) >= now), None)
        if not next_ev:
            return {
                "reply": "You have no upcoming meetings or events on your calendar.",
                "chips": ["What should I work on now?", "Plan my day", "Show risks"],
            }
        loc = f" at {next_ev.location}" if next_ev.location else ""
        return {
            "reply": (
                f"Your next event is **{next_ev.title}** — {_event_date_label(next_ev.start, now)}, "
                f"{_fmt_time(next_ev.start)}–{_fmt_time(next_ev.end)}{loc}."
            ),
            "chips": ["What's my calendar today?", "When am I free?", "Plan my day"],
        }

    if re.search(r"\btomorrow\b", m):
        selected = [e for e in sorted_events if _date_key(e.start) == _date_key(now + DAY)]
        label = "tomorrow"
    elif re.search(r"\btoday\b", m):
        selected = [e for e in sorted_events if _date_key(e.start) == _date_key(now)]
        label = "today"
    elif re.search(r"\b(this week|next week|next 7 days|week)\b", m):
        end = now + timedelta(days=7)
        selected = [e for e in sorted_events if now <= ensure_aware(e.start) <= end]
        label = "in the next 7 days"
    else:
        selected = [e for e in sorted_events if ensure_aware(e.end) >= now][:6]
        label = "upcoming"

    if not selected:
        if label in ("tomorrow", "today") or "next" in label:
            msg = f"Your calendar is clear {label}."
        else:
            msg = "Your calendar is clear — no upcoming events."
        return {"reply": msg, "chips": ["Plan my day", "What should I work on now?", "Show risks"]}

    lines = "\n".join(
        f"- **{e.title}** — {_event_date_label(e.start, now)}, {_fmt_time(e.start)}–{_fmt_time(e.end)}"
        f"{f' · {e.location}' if e.location else ''}"
        for e in selected[:6]
    )
    return {
        "reply": f"Here's your calendar {label} ({len(selected)}):\n\n{lines}",
        "chips": ["When am I free?", "Plan my day", "What should I work on now?"],
    }


def _answer_goals(goals: list[UserGoal], m: str, now: datetime) -> Optional[dict]:
    if not re.search(r"\b(goal|goals|milestone|milestones|roadmap|objective|target)\b", m):
        return None
    if not goals:
        return {
            "reply": "You don't have any goals set up yet. Add one in the Goals view and I'll help break it into milestones.",
            "chips": ["What are my habits?", "Plan my week", "How many tasks do I have?"],
        }
    specific = next((g for g in goals if g.title.lower() in m), None)
    chosen = [specific] if specific else goals
    lines = []
    for g in chosen[:5]:
        pct = int(js_round(clamp(g.progress) * 100))
        nxt = next((ms for ms in g.milestones if not ms.done), None)
        target = f" · target {_fmt_date_short(g.target_date)}" if g.target_date else ""
        milestone = f" · next: {nxt.title}" if nxt else " · all milestones done"
        lines.append(f"- **{g.title}** — {pct}% complete{target}{milestone}")
    if specific:
        g = specific
        ms_lines = "\n".join(
            f"- {'✓' if x.done else '○'} {x.title}{'' if x.done else f' (~{x.eta_weeks}w)'}"
            for x in g.milestones
        )
        pct = int(js_round(clamp(g.progress) * 100))
        days = max(0, math.ceil(hours_until(g.target_date, now) / 24)) if g.target_date else None
        day_part = (
            f" with about {days} day{'s' if days != 1 else ''} until its target date ({_fmt_date_short(g.target_date)})"
            if days is not None
            else ""
        )
        desc = f"\n\n{g.description}" if g.description else ""
        ms = f"\n\nMilestones:\n{ms_lines}" if ms_lines else ""
        return {
            "reply": f"**{g.title}** is **{pct}% complete**{day_part}.{desc}{ms}",
            "chips": ["What are my other goals?", "What should I work on now?", "Plan my week"],
        }
    return {
        "reply": f"Here's where your goals stand ({len(goals)}):\n\n" + "\n".join(lines),
        "chips": ["What's my next deadline?", "Plan my week", "How am I doing?"],
    }


def _habit_streak(habit: UserHabit, now: datetime) -> int:
    done = set(habit.completed)
    cursor = now
    if _date_key(cursor) not in done:
        cursor = cursor - DAY
    streak = 0
    while _date_key(cursor) in done:
        streak += 1
        cursor = cursor - DAY
    return streak


def _answer_habits(habits: list[UserHabit], m: str, now: datetime) -> Optional[dict]:
    if not re.search(r"\b(habit|habits|streak|routine)\b", m):
        return None
    if not habits:
        return {
            "reply": "You don't have any habits tracked yet. Add one in the Habits view and I'll keep an eye on your streaks.",
            "chips": ["What are my goals?", "Plan my day", "How am I doing?"],
        }
    today_key = _date_key(now)
    monday = now - timedelta(days=now.weekday())
    start_key = _date_key(monday)
    specific = next((h for h in habits if h.name.lower() in m), None)
    chosen = [specific] if specific else habits
    lines = []
    for h in chosen[:8]:
        done_today = today_key in h.completed
        this_week = sum(1 for d in h.completed if start_key <= d <= today_key)
        streak = _habit_streak(h, now)
        streak_part = f" · {streak}-day streak" if streak else ""
        lines.append(
            f"- **{h.name}** — {'✓ done today' if done_today else '○ not done today'} · "
            f"{this_week}/{h.target_per_week} this week{streak_part}"
        )
    intro = f"**{specific.name}** status" if specific else "Here are your habits today"
    return {
        "reply": f"{intro}:\n\n" + "\n".join(lines),
        "chips": ["What are my goals?", "How am I doing?", "Plan my day"],
    }


def _answer_summary(tasks: list[Task], events: list[CalendarEvent], productivity: list[ProductivityDay], now: datetime) -> dict:
    briefing = generate_briefing(tasks, events, now)
    load = detect_overload(tasks, events, now)
    prod = compute_productivity_score(tasks, productivity, now)
    if prod.delta == 0:
        delta = "steady versus last week"
    else:
        delta = f"{'up' if prod.delta > 0 else 'down'} {js_num(abs(prod.delta))} points versus last week"
    return {
        "reply": (
            f"{briefing}\n\n{load.message}\n\n"
            f"Productivity score: **{js_num(prod.score)}/100 ({prod.label})** — {delta}."
        ),
        "chips": ["What should I work on now?", "Show risks", "Plan my day"],
    }


def _try_math(message: str) -> Optional[dict]:
    expr = message.strip().lower()
    expr = re.sub(r"^(what\s+is|what's|whats|calculate|compute|solve|how\s+much\s+is)\s+", "", expr)
    expr = re.sub(r"[?=]+\s*$", "", expr)
    expr = re.sub(r"\s+", "", expr)
    if not expr or not re.fullmatch(r"[\d+\-*/().]+", expr) or not re.search(r"\d", expr):
        return None
    if not re.search(r"[+\-*/]", expr):
        return None
    try:
        node = ast.parse(expr, mode="eval").body

        def evaluate(n):
            if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)) and not isinstance(n.value, bool):
                return float(n.value)
            if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.UAdd, ast.USub)):
                v = evaluate(n.operand)
                return v if isinstance(n.op, ast.UAdd) else -v
            if isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Add, ast.Sub, ast.Mult, ast.Div)):
                left, right = evaluate(n.left), evaluate(n.right)
                if isinstance(n.op, ast.Add):
                    return left + right
                if isinstance(n.op, ast.Sub):
                    return left - right
                if isinstance(n.op, ast.Mult):
                    return left * right
                return left / right
            raise ValueError("unsupported")

        value = evaluate(node)
        if not math.isfinite(value):
            return None
        rendered = str(int(value)) if value.is_integer() else format(value, ".12g")
        return {
            "reply": f"That's **{rendered}**.",
            "chips": ["What's due today?", "Plan my day", "Summarize my priorities"],
        }
    except Exception:
        return None


def plan_from_message(
    message: str,
    tasks: list[Task],
    events: list[CalendarEvent],
    now: datetime,
    *,
    date: Optional[datetime] = None,
    pinned_blocks: Optional[list] = None,
    day_start_hour: int = 8,
    day_end_hour: int = 22,
    max_focus_min: int = 90,
    break_min: int = 15,
    history: Optional[list[ChatTurn]] = None,
    goals: Optional[list[UserGoal]] = None,
    habits: Optional[list[UserHabit]] = None,
    productivity: Optional[list[ProductivityDay]] = None,
    settings: Optional[dict] = None,
) -> dict:
    now = ensure_aware(now)
    message = (message or "").strip()
    tasks = tasks or []
    events = events or []
    history = history or []
    goals = goals or []
    habits = habits or []
    productivity = productivity or []
    m = message.lower()
    ranked = _ranked(tasks, now)

    cfg = settings if isinstance(settings, dict) else {}

    def _cfg_int(key: str, fallback: int, lo: int, hi: int) -> int:
        v = cfg.get(key)
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            return fallback
        return max(lo, min(hi, int(round(v))))

    day_start_hour = _cfg_int("dayStartHour", day_start_hour, 0, 23)
    day_end_hour = _cfg_int("dayEndHour", day_end_hour, 1, 24)
    if day_end_hour <= day_start_hour:
        day_end_hour = min(24, day_start_hour + 1)
    max_focus_min = _cfg_int("maxFocusMin", max_focus_min, 15, 480)
    break_min = _cfg_int("breakMin", break_min, 0, 180)

    sched_opts = {
        "date": date,
        "pinned_blocks": pinned_blocks or [],
        "day_start": day_start_hour,
        "day_end": day_end_hour,
        "max_focus": max_focus_min,
        "break_min": break_min,
    }

    if not message:
        return {
            "reply": "Ask me anything — about your tasks, deadlines, calendar, priorities, goals, or habits.",
            "chips": ["What's due today?", "Plan my week", "Summary"],
        }

    def plan_week() -> dict:
        rng = generate_range(
            tasks, events, now, days=7, pinned_blocks=pinned_blocks or [],
            day_start=day_start_hour, day_end=day_end_hour,
            max_focus=max_focus_min, break_min=break_min,
        )
        lines = []
        for i, day in enumerate(rng["days"]):
            focus = [b for b in day["blocks"] if b.kind == "focus"]
            if not focus:
                continue
            label = "Today" if i == 0 else _WEEKDAYS_LONG[ensure_aware(day["date"]).weekday()]
            titles: list[str] = []
            for b in focus:
                if not titles or titles[-1] != b.title:
                    titles.append(b.title)
            items = " · ".join(
                f"{_fmt_time(next(f.start for f in focus if f.title == t))} {t}"
                for t in titles[:3]
            )
            lines.append(f"**{label}** — {items}{' …' if len(titles) > 3 else ''}")
        unplaced = rng["unplaced"]
        warn = ""
        if unplaced:
            names = ", ".join(u["title"] for u in unplaced[:2])
            count = len(unplaced)
            warn = (
                f"\n\n⚠️ {count} item{'s' if count > 1 else ''} won't fit this week ({names}). "
                "Consider trimming scope."
            )
        blocks = generate_schedule(tasks, events, now, **sched_opts)["blocks"]
        return {
            "reply": "Here's a plan for your week, weighted by priority and deadline risk:\n\n"
            + "\n".join(lines)
            + warn
            + "\n\nI front-loaded the highest-risk work and spread the rest so nothing piles up. "
            "Say the word and I'll drop it on your calendar.",
            "schedule": blocks,
            "chips": ["Regenerate", "Show risks", "Add a task"],
        }

    def plan_day() -> dict:
        res = generate_schedule(tasks, events, now, **sched_opts)
        blocks = res["blocks"]
        focus = [b for b in blocks if b.kind == "focus"]
        if not focus and not ranked:
            return {
                "reply": "Nothing to schedule yet. Add a task or two and I'll build your day around them.",
                "chips": ["Add a task", "What are my goals?", "Help"],
            }
        timeline = "\n".join(
            f"{_fmt_time(b.start)}–{_fmt_time(b.end)}  "
            f"{'📅' if b.kind == 'event' else '☕' if b.kind == 'break' else '🚨' if b.rescue else '🎯'} {b.title}"
            for b in [x for x in blocks if x.kind != "buffer"][:8]
        )
        unplaced = res["unplaced"]
        warn = ""
        if unplaced:
            names = ", ".join(u["title"] for u in unplaced[:2])
            count = len(unplaced)
            warn = (
                f"\n\n⚠️ I couldn't fit {count} item{'s' if count > 1 else ''} today ({names}). "
                "They're tight — consider trimming scope or clearing an evening slot."
            )
        soonest = ""
        if ranked:
            soonest = (
                f"\n\nStart with **{ranked[0][0].title}** — "
                f"{js_round(hours_until(ranked[0][0].deadline, now))}h to its deadline."
            )
        return {
            "reply": f"Here's your day, built around your meetings and weighted by priority:\n\n```\n{timeline}\n```{soonest}{warn}",
            "schedule": blocks,
            "chips": ["Regenerate", "What's most urgent?", "Reschedule around a new meeting"],
        }

    action = handle_action(
        message,
        tasks,
        events,
        now,
        goals=goals,
        habits=habits,
        settings=settings,
        pinned_blocks=pinned_blocks,
    )
    if action is not None:
        return action

    if _is_planning_command(m):
        return plan_week() if re.search(r"\b(week|next 7 days|weekly|7[- ]day)\b", m) else plan_day()
    if re.match(r"^(regenerate|re-?optimize|rescue (my )?deadlines?)\b", m):
        return plan_day()

    small_talk = _greeting_or_help(m, now, bool(tasks))
    if small_talk:
        return small_talk

    if re.match(r"^(what time is it|what's the time|whats the time|current time)\b", m):
        return {
            "reply": f"It's **{_fmt_time(now)}** on {_fmt_date_short(now)}.",
            "chips": ["What's due today?", "What's my calendar today?", "Plan my day"],
        }
    if re.match(
        r"^(what('s| is)? (today('s)? date|the date)|what day is (it|today)|what('s| is) today)\b", m
    ):
        date_str = f"{_WEEKDAYS_LONG[now.weekday()]}, {_MONTHS_SHORT[now.month - 1]} {now.day}, {now.year}"
        return {
            "reply": f"Today is **{date_str}**, and it's {_fmt_time(now)}.",
            "chips": ["What's due today?", "What's on my calendar?", "Plan my day"],
        }

    mentioned = _find_mentioned_task(message, tasks)
    if not mentioned and re.search(
        r"\b(it|its|that task|this task|that one|the task|top one|the first one)\b", m
    ):
        mentioned = _find_task_from_history(history, tasks)
    if not mentioned and re.search(r"\b(top one|first one|that one|that task|this task)\b", m) and ranked:
        mentioned = ranked[0][0]
    if mentioned:
        return _answer_task(mentioned, m, now, events)

    if re.match(r"^(show|view|list|what are|what's|whats|open) (my |the )?(subtasks?|steps|breakdown)\b", m):
        target = _find_task_from_history(history, tasks) or (ranked[0][0] if ranked else None)
        if target:
            return _answer_task(target, "subtasks", now, events)
        return {
            "reply": "There are no open tasks to break down yet — add one first and I'll split it into steps.",
            "chips": ["Show my tasks", "Plan my day", "What's due today?"],
        }
    if re.match(r"^(break (it|that|this) down|break down (it|the top one|that)|split (it|that) up)\b", m):
        target = ranked[0][0] if ranked else None
        if target:
            return _answer_task(target, "subtasks", now, events)
        return {
            "reply": "There's no open task to break down yet — add one first and I'll split it into steps.",
            "chips": ["Show my tasks", "Plan my day", "What's due today?"],
        }

    goal_answer = _answer_goals(goals, m, now)
    if goal_answer:
        return goal_answer
    habit_answer = _answer_habits(habits, m, now)
    if habit_answer:
        return habit_answer
    calendar_answer = _answer_calendar(m, events, now)
    if calendar_answer:
        return calendar_answer
    task_answer = _answer_task_query(m, tasks, events, now)
    if task_answer:
        return task_answer

    if re.search(r"\b(miss|risks?|behind|late|on track|make it|slip|danger|delayed)\b", m) and re.search(
        r"\b(deadline|deadlines|task|tasks|am i|going to|going|risks?|miss|behind|late|at risk)\b", m
    ):
        at_risk = sorted(
            (
                (t, r)
                for t, _ in ranked
                for r in [compute_risk(t, now, events)]
                if r.risk >= 55
            ),
            key=lambda x: -x[1].risk,
        )
        if not at_risk:
            return {
                "reply": "Good news — nothing is in the danger zone right now. Everything has enough runway before its deadline.",
                "chips": ["Plan my day", "What should I work on now?", "Summarize my priorities"],
            }
        lines = "\n".join(
            f"- **{t.title}** — {js_num(r.risk)}% miss risk. {r.message}" for t, r in at_risk[:4]
        )
        return {
            "reply": f"Here's what could slip:\n\n{lines}\n\nWant me to rebuild your day around the riskiest ones?",
            "chips": ["Rescue my deadlines", "Break down the top one", "Plan my day"],
        }

    if re.search(
        r"\b(most urgent|top priority|highest priority|what should i (do|work on|start)|what('s| is) (next|first)|what now|start with|focus now|where should i start|what('s| is) my priority)\b",
        m,
    ):
        if not ranked:
            return {
                "reply": "You're all clear — nothing open right now. Want me to pull tomorrow's work forward?",
                "chips": ["Plan my week", "What are my goals?", "How am I doing?"],
            }
        top, p = ranked[0]
        risk = compute_risk(top, now, events)
        return {
            "reply": (
                f"Do **{top.title}** next. {p.reason}\n\n"
                f"It needs about {format_duration(work_remaining_min(top))} more. {risk.message} {risk.recommendation}"
            ),
            "chips": ["When is it due?", "Show risks", "Show my day"],
        }

    if re.search(
        r"\b(summar\w*|brief\w*|overview|how am i doing|productivity|burnout|overload|status report|how('s| is) my day|catch me up|what('s| is) going on|my status|how are things)\b",
        m,
    ):
        return _answer_summary(tasks, events, productivity, now)

    if _is_day_overview_query(m):
        return plan_day()

    if re.search(r"\b(what should i do|what do i do|help me (out|prioritize|organize|plan))\b", m):
        if ranked:
            top, p = ranked[0]
            risk = compute_risk(top, now, events)
            return {
                "reply": (
                    f"Start with **{top.title}**. {p.reason}\n\n"
                    f"It needs about {format_duration(work_remaining_min(top))} more. {risk.message} {risk.recommendation}"
                ),
                "chips": ["When is it due?", "Show risks", "Plan my day"],
            }
        return plan_day()

    math_answer = _try_math(message)
    if math_answer:
        return math_answer

    if re.search(
        r"\b(weather|news|stock|sports? score|who won|capital of|president|translate|write (me )?(a|an) (poem|essay|email|story))\b",
        m,
    ) or re.match(r"^(what|who|where|when|why|how|define|explain|tell me about|can you)\b", m):
        return {
            "reply": (
                "I can't answer open-ended general questions reliably in offline mode because no LLM key is configured. "
                "I can answer anything about your tasks, deadlines, calendar, priorities, goals, habits, and schedule — and quick calculations. "
                "Add OPENROUTER_API_KEY to the backend or frontend environment to unlock full open-ended answers."
            ),
            "chips": ["What's due today?", "What should I work on now?", "Summarize my priorities"],
        }

    return {
        "reply": (
            f"I heard: “{message}”. I'm currently running without an LLM key, so I can't reason about that freely — "
            "but I can look up tasks, deadlines, calendar events, goals, habits, risks, and your schedule. "
            "Add OPENROUTER_API_KEY to enable open-ended answers, or ask me something about your workspace."
        ),
        "chips": ["What's due tomorrow?", "What's on my calendar?", "Summarize my priorities"],
    }
