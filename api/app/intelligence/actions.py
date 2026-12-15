"""Offline Jarvis actions — natural-language control of the whole Pulse workspace.

When an LLM key is configured the model calls the full tool surface in
``app.llm``. Without a key (or when the model is unavailable) this deterministic
parser handles common imperative commands so chat can still create, complete,
reschedule, delete, navigate, and configure everything in Pulse.
"""
from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Optional

from app.schemas import (
    Task,
    CalendarEvent,
    UserGoal,
    UserHabit,
)
from app.intelligence.priority import ensure_aware, format_date, format_time, clamp
from app.intelligence.breakdown import suggest_milestones

_WEEKDAYS = {
    "monday": 0, "mon": 0,
    "tuesday": 1, "tue": 1, "tues": 1,
    "wednesday": 2, "wed": 2,
    "thursday": 3, "thu": 3, "thur": 3, "thurs": 3,
    "friday": 4, "fri": 4,
    "saturday": 5, "sat": 5,
    "sunday": 6, "sun": 6,
}
_MONTHS = {
    "january": 1, "jan": 1, "february": 2, "feb": 2, "march": 3, "mar": 3,
    "april": 4, "apr": 4, "may": 5, "june": 6, "jun": 6, "july": 7, "jul": 7,
    "august": 8, "aug": 8, "september": 9, "sep": 9, "sept": 9,
    "october": 10, "oct": 10, "november": 11, "nov": 11, "december": 12, "dec": 12,
}
_CATEGORY_WORDS = ("study", "work", "personal", "health", "interview", "project", "finance", "other")
_PRIORITY_WORDS = ("critical", "high", "medium", "low")
_NAV_PATHS = {
    "dashboard": "/dashboard", "home": "/dashboard",
    "tasks": "/tasks", "task": "/tasks", "todo": "/tasks", "todos": "/tasks",
    "calendar": "/calendar",
    "planner": "/planner", "planning": "/planner", "schedule": "/planner",
    "chat": "/chat", "jarvis": "/chat",
    "habits": "/habits", "habit": "/habits",
    "goals": "/goals", "goal": "/goals",
    "analytics": "/analytics", "stats": "/analytics", "statistics": "/analytics",
    "insights": "/analytics", "reports": "/analytics",
    "settings": "/settings", "setting": "/settings", "preferences": "/settings",
}
_DAY_RE = re.compile(
    r"\b(?:today|tonight|tomorrow|tmrw|day after tomorrow|"
    r"next\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)|"
    r"this\s+(?:week|morning|afternoon|evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|"
    r"(?:on|by|before|from)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)|"
    r"\bin\s+\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m|days?|weeks?)\b|"
    r"\b(?:january|february|march|april|may|june|july|august|september|october|november|december|"
    r"jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+\d{1,2}(?:st|nd|rd|th)?\b|"
    r"\b\d{4}-\d{2}-\d{2}\b|"
    r"\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b)\b",
    re.I,
)
_WHEN_CUT_RE = re.compile(
    _DAY_RE.pattern
    + r"|\b(?:due|by|on)\s+|"
    r"\b(?:at|around|by|before|after|from|until)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b|"
    r"\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|"
    r"\bfor\s+\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m)\b|"
    r"\bin\s+the\s+(?:morning|afternoon|evening)\b",
    re.I,
)
_VERBS = re.compile(
    r"^(?:add|create|new|make|set up|log|remind me to|book|schedule|put|plan|"
    r"mark|complete|finish|start|begin|delete|remove|cancel|drop|move|reschedule|"
    r"postpone|push|delay|shift|change|update|rename|retitle|open|go to|take me to|"
    r"jump to|switch to|navigate|launch|turn on|turn off|enable|disable|sync|pin|unpin|"
    r"break down|split|toggle|undo|reopen|track|build|quit|stop|clear|set)\b",
    re.I,
)


def _norm_cmd(raw: str) -> str:
    s = re.sub(r"\s+", " ", (raw or "").strip())
    s = re.sub(r"^(?:(?:hey|hi|ok|okay|please)\s+)+", "", s, flags=re.I)
    s = re.sub(r"^(?:(?:can|could|would|will)\s+you(?:\s+please)?|please)\s+", "", s, flags=re.I)
    s = re.sub(r"^(?:please\s+)", "", s, flags=re.I)
    s = re.sub(r"\s+please[.!?]*$", "", s, flags=re.I)
    return s.strip()


def _is_query(m: str) -> bool:
    return bool(
        re.match(r"^(?:what|whats|what's|when|where|why|how|who|which|is|are|was|were|do|does|did|show|tell|list|find)\b", m)
    )


def _match_score(title: str, cmd_lower: str) -> int:
    t = (title or "").lower().strip()
    if not t:
        return 0
    if re.search(r"\b" + re.escape(t) + r"\b", cmd_lower):
        return 1000 + len(t)
    stop = {
        "the", "a", "an", "my", "your", "task", "tasks", "goal", "goals", "habit", "habits",
        "event", "events", "on", "at", "to", "for", "from", "by", "due", "please", "new",
        "done", "complete", "completed", "finish", "finished", "mark", "set", "change",
        "update", "delete", "remove", "move", "reschedule", "add", "create", "start",
        "begin", "past", "today", "tomorrow", "of", "in",
    }
    tokens = [w for w in re.findall(r"[a-z0-9]+", t) if len(w) > 1 and w not in stop]
    if not tokens:
        return 0
    matched = [tok for tok in tokens if re.search(r"\b" + re.escape(tok) + r"\b", cmd_lower)]
    if not matched:
        return 0
    ratio = len(matched) / len(tokens)
    if ratio < 0.5:
        return 0
    return len(matched) * 100 + int(ratio * 100) + sum(len(tok) for tok in matched)


def _best_match(items, cmd_lower: str):
    scored = []
    for item in items:
        title = getattr(item, "title", None) or getattr(item, "name", "")
        s = _match_score(title, cmd_lower)
        if s > 0:
            scored.append((s, item))
    if not scored:
        return None, []
    scored.sort(key=lambda x: -x[0])
    top_score, top = scored[0]
    ties = [it for sc, it in scored if sc == top_score]
    if len(ties) > 1:
        return None, ties
    return top, []


def _find_task(cmd_lower: str, tasks: list[Task], *, open_only: bool = False) -> tuple[Optional[Task], list[Task]]:
    pool = [t for t in tasks if not open_only or t.status not in ("done", "missed")]
    return _best_match(pool, cmd_lower)


def _find_event(cmd_lower: str, events: list[CalendarEvent]):
    return _best_match(events, cmd_lower)


def _find_goal(cmd_lower: str, goals: list[UserGoal]):
    return _best_match(goals, cmd_lower)


def _find_habit(cmd_lower: str, habits: list[UserHabit]):
    return _best_match(habits, cmd_lower)


def _strip_quotes(text: str) -> str:
    t = text.strip()
    if len(t) >= 2 and t[0] == t[-1] and t[0] in ("'", '"'):
        t = t[1:-1].strip()
    return t


def _clean_title(text: str) -> str:
    t = _strip_quotes(
        re.sub(r"^(?:(?:to|called|named|titled|about)\s+|[:,-]\s*)", "", text.strip(), flags=re.I)
    )
    m = _WHEN_CUT_RE.search(t)
    if m:
        t = t[: m.start()]
    t = re.sub(r"[\s,;:.-]+$", "", t)
    t = re.sub(r"\b(?:due|by|on|at|from|until|to|before|for|this|next)$", "", t, flags=re.I).strip()
    t = re.sub(r"[\s,;:.-]+$", "", t)
    t = _strip_quotes(t)
    if t:
        t = t[0].upper() + t[1:]
    return t


def _to24(hour: int, mer: Optional[str], fallback_pm: bool = False) -> int:
    if mer == "pm" and hour < 12:
        return hour + 12
    if mer == "am" and hour == 12:
        return 0
    if mer is None:
        if fallback_pm and hour < 12:
            return hour + 12
        if 1 <= hour <= 7:
            return hour + 12
    return hour


def _parse_clock(text: str) -> Optional[tuple[int, int]]:
    m = re.search(r"\b(?:at|by|around|before|after|from)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", text)
    if m:
        hour, minute, mer = int(m.group(1)), int(m.group(2) or 0), m.group(3)
        if hour > 23 or minute > 59:
            return None
        return _to24(hour, mer), minute
    m = re.search(r"\b(?:at|by|around|before|after)\s+(\d{1,2})(?::(\d{2}))?(?!\d)", text)
    if m:
        hour, minute = int(m.group(1)), int(m.group(2) or 0)
        if hour > 23 or minute > 59:
            return None
        return _to24(hour, None), minute
    return None


def _parse_when(cmd: str, now: datetime, default_hour: int = 18) -> dict:
    """Parse a natural-language date/time into a start datetime + flags."""
    now = ensure_aware(now)
    m = cmd.lower()
    tz = now.tzinfo

    in_match = re.search(
        r"\bin\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|days?|weeks?)\b", m
    )
    if in_match:
        amount = float(in_match.group(1))
        unit = in_match.group(2)
        if re.match(r"^(?:hour|hr|h)", unit):
            return {"start": now + timedelta(hours=amount), "has_date": True, "has_time": True, "explicit": True, "range": None}
        if re.match(r"^(?:minute|min|m)", unit):
            return {"start": now + timedelta(minutes=amount), "has_date": True, "has_time": True, "explicit": True, "range": None}
        if re.match(r"^(?:week)", unit):
            return {"start": now + timedelta(weeks=amount), "has_date": True, "has_time": False, "explicit": True, "range": None}
        return {"start": now + timedelta(days=amount), "has_date": True, "has_time": False, "explicit": True, "range": None}

    target_date = None
    date_found = False

    iso = re.search(r"\b(\d{4})-(\d{2})-(\d{2})\b", m)
    if iso:
        try:
            target_date = datetime(int(iso.group(1)), int(iso.group(2)), int(iso.group(3)), tzinfo=tz)
            date_found = True
        except ValueError:
            target_date = None

    if not date_found:
        month_m = re.search(
            r"\b(january|february|march|april|may|june|july|august|september|october|november|december|"
            r"jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+(\d{1,2})(?:st|nd|rd|th)?\b",
            m,
        )
        if month_m:
            month = _MONTHS[month_m.group(1)]
            day = int(month_m.group(2))
            year = now.year
            try:
                cand = datetime(year, month, day, tzinfo=tz)
                if cand.date() < now.date():
                    cand = datetime(year + 1, month, day, tzinfo=tz)
                target_date = cand
                date_found = True
            except ValueError:
                pass

    if not date_found:
        month_only = re.search(
            r"\b(?:in\s+|by\s+|before\s+|until\s+|for\s+|during\s+|to\s+)?"
            r"(january|february|march|april|may|june|july|august|september|october|november|december|"
            r"jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b",
            m,
        )
        if month_only and re.search(r"\b(?:in|by|before|until|for|during|to)\s+", m):
            month = _MONTHS[month_only.group(1)]
            year = now.year
            if month < now.month:
                year += 1
            try:
                next_month = datetime(year + (1 if month == 12 else 0), (month % 12) + 1, 1, tzinfo=tz)
                target_date = next_month - timedelta(days=1)
                date_found = True
            except ValueError:
                pass

    if not date_found:
        if re.search(r"\bday after tomorrow\b", m):
            target_date = now + timedelta(days=2)
            date_found = True
        elif re.search(r"\btomorrow\b|\btmrw\b", m):
            target_date = now + timedelta(days=1)
            date_found = True
        elif re.search(r"\btoday\b|\btonight\b", m):
            target_date = now
            date_found = True
        elif re.search(r"\bnext week\b", m):
            target_date = now + timedelta(days=7)
            date_found = True
        elif re.search(r"\bnext month\b", m):
            target_date = now + timedelta(days=30)
            date_found = True
        else:
            wd = re.search(
                r"\b(?:(next|this|coming)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
                r"mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b",
                m,
            )
            if wd:
                prefix = wd.group(1)
                target_wd = _WEEKDAYS[wd.group(2)]
                delta = (target_wd - now.weekday()) % 7
                if prefix == "next" and delta == 0:
                    delta = 7
                cand = now + timedelta(days=delta)
                target_date = cand
                date_found = True

    clock = _parse_clock(m)
    time_word = None
    if clock is None:
        tw = re.search(r"\b(?:tomorrow|today|this|in the|next)\s+(morning|afternoon|evening)\b|\b(noon|midday|midnight)\b", m)
        if tw:
            word = tw.group(1) or tw.group(2)
            time_word = {"morning": 9, "afternoon": 14, "evening": 19, "noon": 12, "midday": 12, "midnight": 23}.get(word)
        elif re.search(r"\btonight\b", m):
            time_word = 20
    has_time = clock is not None or time_word is not None
    hour, minute = (clock[0], clock[1]) if clock else (time_word if time_word is not None else default_hour, 0)

    if target_date is not None and not has_time:
        start = target_date.replace(hour=default_hour, minute=0, second=0, microsecond=0)
        return {"start": start, "has_date": True, "has_time": False, "explicit": True, "range": None}

    if target_date is None and has_time:
        start = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
        if start < now:
            start = start + timedelta(days=1)
        return {"start": start, "has_date": False, "has_time": True, "explicit": True, "range": None}

    if target_date is None and not has_time:
        start = (now + timedelta(days=1)).replace(hour=default_hour, minute=0, second=0, microsecond=0)
        return {"start": start, "has_date": False, "has_time": False, "explicit": False, "range": None}

    start = ensure_aware(target_date).replace(hour=hour, minute=minute, second=0, microsecond=0)
    return {"start": start, "has_date": True, "has_time": True, "explicit": True, "range": None}


def _parse_duration_minutes(m: str, default: float = 60.0) -> float:
    dur = re.search(r"\bfor\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b", m)
    if not dur:
        return default
    n = float(dur.group(1))
    return n * 60 if re.match(r"^(?:hour|hr|h)", dur.group(2)) else n


def _parse_event_range(cmd: str, now: datetime, default_hour: int = 9) -> tuple[datetime, datetime, dict]:
    m = cmd.lower()
    when = _parse_when(cmd, now, default_hour=default_hour)
    range_match = re.search(
        r"\b(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|\bto\b|\buntil\b)\s*"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b",
        m,
    )
    if range_match:
        sh, sm, smer = int(range_match.group(1)), int(range_match.group(2) or 0), range_match.group(3)
        eh, em, emer = int(range_match.group(4)), int(range_match.group(5) or 0), range_match.group(6)
        if sh <= 23 and eh <= 23 and sm <= 59 and em <= 59:
            if smer is None and emer is not None:
                smer = emer
            if emer is None and smer is not None:
                emer = smer
            start_h = _to24(sh, smer, fallback_pm=False)
            end_h = _to24(eh, emer, fallback_pm=False)
            if end_h <= start_h and emer is None and end_h < 12:
                end_h += 12
            if end_h <= start_h and emer == "pm" and smer == "pm" and start_h >= 12 and start_h - 12 < end_h:
                start_h -= 12
            base_date = when["start"].date()
            start = when["start"].replace(hour=start_h, minute=sm, second=0, microsecond=0)
            if not when["has_date"] and start < ensure_aware(now):
                start = start + timedelta(days=1)
            end = start.replace(hour=end_h, minute=em, second=0, microsecond=0)
            if end <= start:
                end = end + timedelta(days=1)
            return start, end, {**when, "has_date": True, "has_time": True, "explicit": True}

    duration = _parse_duration_minutes(m)
    start = when["start"]
    end = start + timedelta(minutes=duration)
    return start, end, when


def _due_label(dt: datetime, now: datetime) -> str:
    dt = ensure_aware(dt)
    now = ensure_aware(now)
    if dt.date() == now.date():
        return f"today at {format_time(dt)}"
    if dt.date() == (now + timedelta(days=1)).date():
        return f"tomorrow at {format_time(dt)}"
    return f"{format_date(dt)} at {format_time(dt)}"


def _date_label(dt: datetime, now: datetime) -> str:
    dt = ensure_aware(dt)
    now = ensure_aware(now)
    if dt.date() == now.date():
        return "Today"
    if dt.date() == (now + timedelta(days=1)).date():
        return "Tomorrow"
    return format_date(dt)


def _infer_category(text: str) -> str:
    t = text.lower()
    if re.search(r"\b(interview|resume|leetcode|dsa|mock)\b", t):
        return "interview"
    if re.search(r"\b(study|read|reading|assignment|exam|homework|chapter|lecture|course|learn)\b", t):
        return "study"
    if re.search(r"\b(gym|workout|run|health|doctor|dentist|meditat|yoga|sleep|diet)\b", t):
        return "health"
    if re.search(r"\b(finance|budget|bill|invoice|tax|pay|payment|rent|expense)\b", t):
        return "finance"
    if re.search(r"\b(project|feature|ship|release|deploy|build|launch)\b", t):
        return "project"
    if re.search(r"\b(personal|family|birthday|gift|clean|grocer|errand|call mom)\b", t):
        return "personal"
    if re.search(r"\b(work|email|report|meeting|client|standup|sprint|review|presentation|deck)\b", t):
        return "work"
    return "other"


def _infer_icon(text: str) -> str:
    t = text.lower()
    if re.search(r"\b(read|book|study|learn)\b", t):
        return "BookOpen"
    if re.search(r"\b(gym|workout|run|exercise|fitness)\b", t):
        return "Dumbbell"
    if re.search(r"\b(code|program|build|leetcode|dsa|project)\b", t):
        return "Code2"
    if re.search(r"\b(meditat|mind|journal|sleep)\b", t):
        return "Brain"
    if re.search(r"\b(water|drink|hydrat)\b", t):
        return "GlassWater"
    return "Sparkles"


def _parse_estimate_min(cmd: str) -> int:
    m = re.search(
        r"\b(?:for|takes?|estimate(?:d)?(?:\s+at)?|about)\s+(\d+(?:\.\d+)?)\s*"
        r"(hours?|hrs?|h|minutes?|mins?|m)\b",
        cmd,
        re.I,
    )
    if not m:
        return 60
    n = float(m.group(1))
    minutes = n * 60 if re.match(r"^(?:hour|hr|h)", m.group(2).lower()) else n
    return max(5, int(round(minutes)))


def _handle_task_create(cmd: str, m: str, now: datetime) -> Optional[dict]:
    rest = None
    patterns = [
        r"^(?:add|create|new|make|set up|log)\s+(?:me\s+)?(?:a\s+|an\s+|new\s+|another\s+)?(?:task|todo|to-do|reminder)\b[\s:,-]*(.*)$",
        r"^(?:add|create|new|make)\s+(.+?)\s+to\s+(?:my\s+)?(?:tasks?|to-?dos?)\s*$",
        r"^remind me to\s+(.+)$",
    ]
    for idx, pat in enumerate(patterns):
        mm = re.match(pat, cmd, re.I)
        if mm:
            rest = mm.group(1)
            break
    if rest is None:
        return None

    title = _clean_title(rest)
    if not title:
        return {
            "reply": "What should the task be? Try “Add a task to prep my interview tomorrow at 5pm”.",
            "chips": ["Add a task to review notes due tomorrow", "What's due today?", "Plan my day"],
            "mutations": [],
        }
    when = _parse_when(cmd, now, default_hour=18)
    deadline = when["start"]
    estimate = _parse_estimate_min(cmd)
    category = _infer_category(title)
    difficulty = "medium"
    if re.search(r"\b(hard|complex|difficult|huge|big)\b", m):
        difficulty = "hard"
    elif re.search(r"\b(easy|quick|simple|small)\b", m):
        difficulty = "easy"
    importance = None
    if re.search(r"\b(urgent|asap|critical|high priority|most important)\b", m):
        importance = 5
    task_payload = {
        "title": title,
        "category": category,
        "difficulty": difficulty,
        "estimateMin": estimate,
        "deadline": deadline.isoformat(),
    }
    if importance is not None:
        task_payload["importance"] = importance
    return {
        "reply": f"Added **{title}** to your tasks — due **{_due_label(deadline, now)}** ({category}, ~{estimate} min).",
        "chips": ["Plan my day", "What's due today?", "Show all tasks"],
        "mutations": [{"type": "create", "task": task_payload}],
    }


def _handle_event_create(cmd: str, m: str, now: datetime) -> Optional[dict]:
    em = re.match(r"^(?:add|create|schedule|new|book|put|set up|plan)\s+(.*)$", cmd, re.I)
    if not em:
        return None
    if re.search(r"\b(?:tasks?|to-?dos?|notes?|reminders?|goals?|habits?|subtasks?)\b", m):
        return None
    rest = em.group(1)
    has_event_word = re.search(
        r"\b(calendar|meeting|meetings|appointment|appointments|event|events|call|class|lecture|"
        r"standup|sync|interview|session|lunch|dinner|breakfast|coffee|party|flight|train|"
        r"doctor|dentist|gym|workout)\b",
        m,
    )
    if not has_event_word:
        return None
    rest = re.sub(r"^(?:a\s+|an\s+|new\s+|another\s+)?(?:calendar\s+)?", "", rest, flags=re.I)
    rest = re.sub(r"^(?:event|calendar event)\b[\s:,-]*", "", rest, flags=re.I)
    rest = re.sub(r"\s+(?:to|on|in|onto)\s+(?:my\s+|the\s+)?calendar\b.*$", "", rest, flags=re.I)
    title = _clean_title(rest)
    if not title:
        return {
            "reply": "What's the event title? Try “Add a meeting with Sam tomorrow at 3pm”.",
            "chips": ["Add a meeting tomorrow at 3pm", "What's on my calendar?", "Plan my day"],
            "mutations": [],
        }
    start, end, _when = _parse_event_range(cmd, now, default_hour=9)
    if re.search(r"\b(dentist|doctor|gym|workout|lunch|dinner|breakfast|coffee|personal|family|party)\b", m):
        kind = "personal"
    elif re.search(r"\b(meeting|call|standup|interview|sync|appointment)\b", m):
        kind = "meeting"
    elif re.search(r"\b(class|lecture|seminar|course)\b", m):
        kind = "class"
    else:
        kind = "event"
    date_label = _date_label(start, now)
    return {
        "reply": (
            f"Added **{title}** to your calendar — **{date_label.lower() if date_label in ('Today', 'Tomorrow') else date_label}**, "
            f"{format_time(start)}–{format_time(end)}."
        ),
        "chips": ["What's on my calendar?", "Plan my day", "When am I free?"],
        "mutations": [{
            "type": "create_event",
            "event": {
                "title": title,
                "start": start.isoformat(),
                "end": end.isoformat(),
                "kind": kind,
            },
        }],
    }


def _handle_goal_create(cmd: str, m: str, now: datetime) -> Optional[dict]:
    gm = re.match(
        r"^(?:add|create|new|make|set\s+up|set\s+(?:a|an|new|another))\s+"
        r"(?:a\s+|an\s+|new\s+|another\s+)?(?:new\s+)?goal\b[\s:,-]*(.*)$",
        cmd,
        re.I,
    )
    if not gm:
        return None
    rest = gm.group(1)
    title = _clean_title(rest)
    if not title:
        return {
            "reply": "What goal should I set up? Try “Create a goal to land a summer internship by October”.",
            "chips": ["Create a goal to learn TypeScript", "What are my goals?", "Plan my week"],
            "mutations": [],
        }
    milestones_raw = suggest_milestones(title)
    total_weeks = sum(int(x.get("eta_weeks", 1)) for x in milestones_raw) or 4
    when = _parse_when(cmd, now, default_hour=18)
    if when["explicit"] and when["has_date"]:
        target = when["start"]
    else:
        target = (now + timedelta(weeks=total_weeks)).replace(hour=18, minute=0, second=0, microsecond=0)
    milestones = [
        {"title": x["title"], "done": False, "etaWeeks": int(x.get("eta_weeks", 1))}
        for x in milestones_raw
    ]
    goal = {
        "title": title,
        "description": "AI-generated roadmap",
        "targetDate": target.isoformat(),
        "progress": 0.0,
        "category": _infer_category(title),
        "milestones": milestones,
    }
    return {
        "reply": (
            f"Created goal **{title}** with {len(milestones)} milestones, targeting "
            f"**{_date_label(target, now)}**."
        ),
        "chips": ["What are my goals?", "Plan my week", "What should I work on now?"],
        "mutations": [{"type": "create_goal", "goal": goal}],
    }


def _handle_habit_create(cmd: str, m: str, now: datetime) -> Optional[dict]:
    hm = re.match(
        r"^(?:add|create|new|start|track|build)\s+(?:a\s+|an\s+|new\s+|another\s+)?"
        r"(?:daily\s+|weekly\s+)?habit\b[\s:,-]*(.*)$",
        cmd,
        re.I,
    )
    if not hm:
        return None
    rest = hm.group(1)
    cadence = "daily"
    target = 7
    freq = re.search(r"\b(\d{1,2})\s*(?:times?|x|days?)\s*(?:a|per|each)\s*week\b", m)
    if freq:
        target = max(1, min(14, int(freq.group(1))))
        cadence = "weekly"
    elif re.search(r"\b(?:weekdays?|workdays?|mon(?:day)?\s*(?:-|to)\s*fri(?:day)?)\b", m):
        cadence = "weekdays"
        target = 5
    elif re.search(r"\b(?:weekly|once a week)\b", m):
        cadence = "weekly"
        target = 1
    elif re.search(r"\b(?:daily|every day|each day|every single day)\b", m):
        cadence = "daily"
        target = 7
    name_text = re.sub(
        r"\b(?:daily|every day|each day|every single day|weekly|once a week|weekdays?|workdays?|"
        r"\d{1,2}\s*(?:times?|x|days?)\s*(?:a|per|each)\s*week|"
        r"mon(?:day)?\s*(?:-|to)\s*fri(?:day)?)\b",
        " ",
        rest,
        flags=re.I,
    )
    name = _clean_title(name_text)
    name = re.sub(r"\s{2,}", " ", name).strip()
    if not name:
        return {
            "reply": "What habit should I track? Try “Start a daily habit to read 20 pages”.",
            "chips": ["Start a daily habit to meditate", "How are my habits?", "Plan my day"],
            "mutations": [],
        }
    habit = {
        "name": name,
        "icon": _infer_icon(name),
        "cadence": cadence,
        "color": "brand",
        "completed": [],
        "targetPerWeek": target,
    }
    return {
        "reply": (
            f"Started tracking **{name}** — {cadence} ({target}× per week). "
            "Say “mark it done” whenever you complete it."
        ),
        "chips": ["How are my habits?", "Plan my day", "What are my goals?"],
        "mutations": [{"type": "create_habit", "habit": habit}],
    }


_SETTING_TOGGLES = [
    ("smartReminders", "smart reminders", r"smart\s+reminders?"),
    ("dailyBriefing", "daily briefing", r"daily\s+briefing|morning\s+briefing"),
    ("weeklyReview", "weekly review", r"weekly\s+review"),
    ("deadlineAlerts", "deadline alerts", r"deadline\s+(?:alerts?|warnings?)"),
    ("energyAware", "energy-aware scheduling", r"energy[ -]?aware(?:\s+scheduling)?"),
    ("autoReschedule", "auto-reschedule", r"auto[ -]?reschedul(?:e|ing)?"),
]


def _hour_label(hour: int) -> str:
    hour = hour % 24
    return f"{hour % 12 or 12}{'AM' if hour < 12 else 'PM'}"


def _setting_polarity(m: str, start: int, end: int) -> Optional[bool]:
    window = m[max(0, start - 34): min(len(m), end + 34)]
    if re.search(r"\b(?:disable|deactivate|turn\s+off|switch\s+off|shut\s+off|stop|mute)\b|\boff\b", window):
        return False
    if re.search(r"\b(?:enable|activate|turn\s+on|switch\s+on|unmute)\b|\bon\b", window):
        return True
    return None


def _handle_settings(cmd: str, m: str, now: datetime) -> Optional[dict]:
    if re.match(r"^(?:what|whats|what's|show|tell|list|how|do|does|did|are|is)\b", m):
        return None
    updates: dict = {}
    parts: list[str] = []

    wh = re.search(
        r"\b(?:work(?:ing)?\s*(?:hours?|day)|workday|day\s+hours|hours)\b[^0-9]{0,20}"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|\bto\b|\buntil\b)\s*"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b",
        m,
    )
    if wh:
        sh, sm, smer = int(wh.group(1)), int(wh.group(2) or 0), wh.group(3)
        eh, em, emer = int(wh.group(4)), int(wh.group(5) or 0), wh.group(6)
        if smer is None and 1 <= sh <= 7 and sh >= 6:
            sh = sh
        if smer is not None:
            sh = _to24(sh, smer)
        if emer is not None:
            eh = _to24(eh, emer)
        else:
            if eh < 12 and (eh <= 7 or eh < sh or sh >= 8):
                eh += 12
        if sh == 24:
            sh = 0
        if 0 <= sh <= 23 and 1 <= eh <= 24 and eh > sh:
            updates["dayStartHour"] = sh
            updates["dayEndHour"] = eh
            parts.append(f"work hours {_hour_label(sh)}–{_hour_label(eh % 24)}")

    sm2 = re.search(
        r"\b(?:start|begin)\s+(?:my\s+|the\s+)?(?:work(?:ing)?\s+)?(?:day|work)\b.*?\b(?:at|by|to)\s+"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b",
        m,
    )
    if sm2:
        hour = int(sm2.group(1)) % 24
        mer = sm2.group(3)
        if mer:
            hour = _to24(hour, mer)
        if 0 <= hour <= 23:
            updates["dayStartHour"] = hour
            parts.append(f"day starts at {_hour_label(hour)}")

    em2 = re.search(
        r"\b(?:end|finish|close)\s+(?:my\s+|the\s+)?(?:work(?:ing)?\s+)?(?:day|work)\b.*?\b(?:at|by|to)\s+"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b",
        m,
    )
    if em2:
        hour = int(em2.group(1)) % 24
        mer = em2.group(3)
        if mer:
            hour = _to24(hour, mer)
        else:
            start_h = updates.get("dayStartHour")
            if hour < 12 and (hour <= 7 or (start_h is not None and hour <= start_h) or hour >= 8):
                if hour < 12:
                    hour += 12
            if hour == 12 and not mer:
                pass
        if 1 <= hour <= 24:
            updates["dayEndHour"] = hour
            parts.append(f"day ends at {_hour_label(hour % 24)}")

    focus = re.search(
        r"\b(?:set|change|update|make)\s+(?:my\s+|the\s+)?(?:max\s+)?(?:focus|pomodoro|deep[ -]?work)"
        r"(?:\s+(?:sessions?|blocks?|length|time|timer))?\s+(?:to|at|for|=)\s*(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b",
        m,
    ) or re.search(r"\bmax\s*focus\s*(?:to|=|:)?\s*(\d{1,3})\b", m) or re.search(
        r"\b(?:focus|pomodoro)(?:\s+session)?\s+(?:length|time)\s+(?:to\s+|at\s+|is\s+)?(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b", m
    )
    if focus:
        val = max(15, min(480, int(focus.group(1))))
        updates["maxFocusMin"] = val
        parts.append(f"max focus {val} min")

    brk = re.search(
        r"\b(?:set|change|update|make)\s+(?:my\s+|the\s+)?break(?:s|\s+length|\s+time)?\s+(?:to|at|for|=)\s*(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b",
        m,
    ) or re.search(r"\bbreak\s+(?:length|time)\s+(?:to\s+|at\s+|is\s+)?(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b", m)
    if brk:
        val = max(0, min(180, int(brk.group(1))))
        updates["breakMin"] = val
        parts.append(f"break {val} min")

    style = re.search(r"\bplanning\s+style\b[^a-z]{0,20}\b(relaxed|balanced|aggressive)\b", m) or re.search(
        r"\b(?:set|change|update|make)\s+(?:my\s+|the\s+)?(?:planning\s+)?style\s+(?:to\s+)?(relaxed|balanced|aggressive)\b",
        m,
    ) or re.search(r"\b(?:be|more)\s+(relaxed|balanced|aggressive)\s+(?:in\s+)?(?:planning|scheduling)\b", m)
    if style:
        val = style.group(1)
        updates["planningStyle"] = val
        parts.append(f"planning style {val}")

    for key, label, pattern in _SETTING_TOGGLES:
        for match in re.finditer(pattern, m):
            polarity = _setting_polarity(m, match.start(), match.end())
            if polarity is not None:
                updates[key] = polarity
                parts.append(f"{label} {'on' if polarity else 'off'}")

    if not updates:
        return None
    return {
        "reply": "Updated settings: " + ", ".join(parts) + ".",
        "chips": ["Plan my day", "Show my day", "What's due today?"],
        "mutations": [{"type": "update_settings", "updates": updates}],
    }


def _handle_navigate(cmd: str, m: str) -> Optional[dict]:
    nav = re.match(
        r"^(?:open|go\s+to|goto|take\s+me\s+to|jump\s+to|navigate(?:\s+to)?|switch\s+to|launch)\s+"
        r"(?:the\s+|my\s+|me\s+to\s+the\s+)?([a-z][a-z ]*?)(?:\s+(?:page|view|tab|screen|section|workspace))?\s*[.!]*$",
        cmd,
        re.I,
    )
    if not nav:
        nav = re.match(r"^show\s+(?:me\s+)?the\s+([a-z][a-z ]*?)\s+(?:page|view|tab|screen)\s*[.!]*$", cmd, re.I)
    if not nav:
        if re.fullmatch(r"(?:go\s+)?home", m):
            target = "dashboard"
        else:
            return None
    else:
        phrase = nav.group(1).strip().lower()
        words = phrase.split()
        target = None
        for word in reversed(words):
            if word in _NAV_PATHS:
                target = word
                break
        if target is None:
            for word in words:
                for key in _NAV_PATHS:
                    if re.search(r"\b" + re.escape(key) + r"\b", word):
                        target = key
                        break
                if target:
                    break
        if target is None:
            return None
    path = _NAV_PATHS[target]
    label = target.capitalize()
    if target == "todo":
        label = "Tasks"
    return {
        "reply": f"Opening **{label}**.",
        "chips": ["What's due today?", "Plan my day", "Summarize my priorities"],
        "mutations": [{"type": "navigate", "path": path}],
    }


def _handle_sync(m: str) -> Optional[dict]:
    if not re.match(r"^(?:sync|connect|refresh|pull|import|load)\b", m):
        return None
    targets: list[str] = []
    if re.search(r"\bcalendar\b", m):
        targets.append("calendar")
    if re.search(r"\btasks?\b|\bto-?dos?\b", m):
        targets.append("tasks")
    if not targets:
        return None
    mutations = [{"type": "sync_integration", "target": t} for t in targets]
    labels = {"calendar": "Google Calendar", "tasks": "Google Tasks"}
    names = " and ".join(labels[t] for t in targets)
    return {
        "reply": f"Syncing {names} into Pulse now.",
        "chips": ["What's on my calendar?", "What's due today?", "Plan my day"],
        "mutations": mutations,
    }


def _handle_pin(cmd: str, m: str, now: datetime, tasks: list[Task], pinned_blocks: list) -> Optional[dict]:
    if re.match(r"^unpin\b", m) or (
        re.match(r"^(?:clear|remove|delete)\b", m)
        and re.search(r"\b(?:pins?|pinned(?:\s+blocks?)?)\b", m)
    ):
        if re.search(r"\b(?:all|everything|every)\b", m):
            return {
                "reply": "Cleared all pinned focus blocks.",
                "chips": ["Plan my day", "Show my day", "What's due today?"],
                "mutations": [{"type": "unpin_block", "all": True}],
            }
        block, ties = _best_match(pinned_blocks, m)
        if ties:
            lines = ", ".join(f"**{getattr(b, 'title', '')}**" for b in ties[:3])
            return {
                "reply": f"Which pinned block did you mean: {lines}?",
                "chips": ["Show my day", "Plan my day", "What's due today?"],
                "mutations": [],
            }
        if not block:
            return {
                "reply": "I couldn't find that pinned block. Ask “Show my day” to see what's pinned.",
                "chips": ["Show my day", "Plan my day", "What's due today?"],
                "mutations": [],
            }
        block_id = getattr(block, "id", None) or (block.get("id") if isinstance(block, dict) else None)
        return {
            "reply": f"Unpinned **{getattr(block, 'title', 'focus block')}**.",
            "chips": ["Show my day", "Plan my day", "What's due today?"],
            "mutations": [{"type": "unpin_block", "id": block_id}],
        }
    if not re.match(r"^pin\b", m):
        return None
    when = _parse_when(cmd, now, default_hour=9)
    start, end, _info = _parse_event_range(cmd, now, default_hour=9)
    if not _info["has_time"]:
        return {
            "reply": "When should I pin that block? Try “Pin a focus block tomorrow from 3pm to 5pm”.",
            "chips": ["Show my day", "Plan my day", "What's due today?"],
            "mutations": [],
        }
    task, _ = _find_task(m, tasks, open_only=True)
    if task:
        title = task.title
        block = {
            "title": title,
            "kind": "focus",
            "start": start.isoformat(),
            "end": end.isoformat(),
            "taskId": task.id,
            "pinned": True,
        }
    else:
        rest = re.sub(r"^pin\b", "", cmd, flags=re.I).strip()
        rest = re.sub(r"^(?:a\s+|an\s+|the\s+|my\s+)", "", rest, flags=re.I).strip()
        title = _clean_title(rest) or "Focus block"
        block = {
            "title": title,
            "kind": "focus",
            "start": start.isoformat(),
            "end": end.isoformat(),
            "pinned": True,
        }
    return {
        "reply": f"Pinned **{title}** for {_date_label(start, now)} {format_time(start)}–{format_time(end)}.",
        "chips": ["Show my day", "Plan my day", "What's due today?"],
        "mutations": [{"type": "pin_block", "block": block}],
    }


def _handle_breakdown(cmd: str, m: str, tasks: list[Task], now: datetime) -> Optional[dict]:
    bm = re.match(r"^(?:break\s+down|split(?:\s+up)?)\s+(?:the\s+)?(.+?)(?:\s+into\s+.*)?$", cmd, re.I)
    if not bm:
        return None
    target_text = bm.group(1).strip().lower()
    if re.fullmatch(r"(?:it|that|this|that task|this task|that one|top one|the top one|the first one|first one|the top task)", target_text):
        open_tasks = sorted(
            (t for t in tasks if t.status not in ("done", "missed")),
            key=lambda t: -_priority_score(t, now),
        )
        if not open_tasks:
            return None
        task = open_tasks[0]
    elif re.search(r"\b(?:my\s+)?tasks?\b", target_text) and not _find_task(target_text, tasks)[0]:
        return None
    else:
        task, ties = _find_task(m, tasks, open_only=False)
        if ties:
            lines = ", ".join(f"**{t.title}**" for t in ties[:3])
            return {
                "reply": f"Which task should I break down: {lines}?",
                "chips": ["Show all tasks", "Plan my day", "What's due today?"],
                "mutations": [],
            }
        if not task:
            return {
                "reply": "I couldn't find that task to break down. Try naming it more specifically.",
                "chips": ["Show all tasks", "Plan my day", "What's due today?"],
                "mutations": [],
            }
    return {
        "reply": f"Breaking **{task.title}** into actionable subtasks…",
        "chips": ["Show my subtasks", "Plan my day", "What should I work on now?"],
        "mutations": [{"type": "breakdown_task", "taskId": task.id}],
    }


def _priority_score(task: Task, now: datetime) -> float:
    try:
        from app.intelligence.priority import compute_priority
        return float(compute_priority(task, ensure_aware(now)).score)
    except Exception:
        return 0.0


def _handle_subtasks(cmd: str, m: str, tasks: list[Task]) -> Optional[dict]:
    if not re.search(r"\bsubtasks?\b", m):
        return None
    add_m = re.match(
        r"^(?:add|create)\s+(?:a\s+|new\s+)?subtask\s+(?:called\s+|titled\s+)?(.+?)\s+"
        r"(?:to|for|under|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+)$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:add|create)\s+(.+?)\s+as\s+(?:a\s+)?subtask\s+(?:to|for|of|under|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+)$",
        cmd,
        re.I,
    )
    if add_m:
        sub_title = _strip_quotes(add_m.group(1)).strip()
        sub_title = re.sub(r"\b(?:done|complete)\b$", "", sub_title, flags=re.I).strip()
        task_query = add_m.group(2)
        task, ties = _find_task(task_query, tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties:
            lines = ", ".join(f"**{t.title}**" for t in ties[:3])
            return {
                "reply": f"Which task should I add that subtask to: {lines}?",
                "chips": ["Show all tasks", "Plan my day", "What's due today?"],
                "mutations": [],
            }
        if not task:
            return {
                "reply": "I couldn't find the task for that subtask. Name the parent task clearly.",
                "chips": ["Show all tasks", "Plan my day", "What's due today?"],
                "mutations": [],
            }
        if not sub_title:
            return None
        estimate = _parse_estimate_min(cmd)
        mutation = {"type": "add_subtask", "taskId": task.id, "title": sub_title}
        if estimate != 60:
            mutation["estimateMin"] = estimate
        return {
            "reply": f"Added subtask **{sub_title}** to **{task.title}**.",
            "chips": ["Show my subtasks", "Plan my day", "What should I work on now?"],
            "mutations": [mutation],
        }

    mark_m = re.match(
        r"^(undo|unmark|uncheck|reopen|mark|complete|finish|check\s+off|tick|toggle)\s+"
        r"(?:the\s+)?subtask\s+(.+?)(?:\s+(?:as\s+)?(done|complete|completed|finished))?"
        r"(?:\s+(?:of|on|in|for)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+))?$",
        cmd,
        re.I,
    ) or re.match(
        r"^(undo|unmark|uncheck|reopen|mark|complete|finish|check\s+off|tick|toggle)\s+"
        r"(?:the\s+)?(.+?)\s+subtask(?:\s+(?:as\s+)?(done|complete|completed|finished))?"
        r"(?:\s+(?:of|on|in|for)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+))?$",
        cmd,
        re.I,
    )
    if not mark_m:
        return None
    verb = mark_m.group(1).lower()
    sub_query = _strip_quotes(mark_m.group(2)).strip()
    sub_query = re.sub(r"\s+(?:as\s+)?(?:done|complete|completed|finished)$", "", sub_query, flags=re.I).strip()
    task_query = mark_m.group(4)
    candidates: list[tuple[int, Task, object]] = []
    pool = tasks
    if task_query:
        parent, _ = _find_task(task_query, tasks, open_only=False)
        if parent:
            pool = [parent]
    for t in pool:
        for s in t.subtasks or []:
            sc = _match_score(s.title, sub_query.lower())
            if sc > 0:
                candidates.append((sc, t, s))
    if not candidates:
        return {
            "reply": "I couldn't find that subtask. Try “Show my subtasks” to see what's open.",
            "chips": ["Show my subtasks", "Show all tasks", "Plan my day"],
            "mutations": [],
        }
    candidates.sort(key=lambda x: -x[0])
    if len(candidates) > 1 and candidates[0][0] == candidates[1][0]:
        opts = ", ".join(f"**{c[2].title}**" for c in candidates[:3])
        return {
            "reply": f"Which subtask did you mean: {opts}?",
            "chips": ["Show my subtasks", "Show all tasks", "Plan my day"],
            "mutations": [],
        }
    _, task, sub = candidates[0]
    want_done = not verb.startswith(("undo", "unmark", "uncheck", "reopen"))
    if verb == "toggle":
        return {
            "reply": f"Toggled subtask **{sub.title}** on **{task.title}**.",
            "chips": ["Show my subtasks", "What should I work on now?", "Plan my day"],
            "mutations": [{"type": "toggle_subtask", "taskId": task.id, "subtaskId": sub.id}],
        }
    if sub.done == want_done:
        status = "already done" if want_done else "already open"
        return {
            "reply": f"Subtask **{sub.title}** on **{task.title}** is {status}.",
            "chips": ["Show my subtasks", "What should I work on now?", "Plan my day"],
            "mutations": [],
        }
    return {
        "reply": (
            f"Marked subtask **{sub.title}** {'done' if want_done else 'open'} on **{task.title}**."
        ),
        "chips": ["Show my subtasks", "What should I work on now?", "Plan my day"],
        "mutations": [
            {"type": "toggle_subtask", "taskId": task.id, "subtaskId": sub.id, "done": want_done}
        ],
    }


def _handle_goal_actions(cmd: str, m: str, now: datetime, goals: list[UserGoal]) -> Optional[dict]:
    if not re.search(r"\bgoals?\b|\bmilestones?\b", m):
        return None

    ms_match = re.match(
        r"^(mark|set|complete|finish|check\s+off|tick|toggle|reopen|uncomplete|undo)\s+"
        r"(?:the\s+|my\s+)?milestone\s+(.+?)\s+(?:as\s+)?(?:done|complete|completed|finished)"
        r"(?:\s+(?:in|of|on|for|from)\s+(?:goal\s+)?(.+))?$",
        cmd,
        re.I,
    ) or re.match(
        r"^(complete|finish|toggle|reopen|uncomplete|undo)\s+(?:the\s+|my\s+)?milestone\s+(.+?)"
        r"(?:\s+(?:in|of|on|for|from)\s+(?:goal\s+)?(.+))?$",
        cmd,
        re.I,
    )
    if ms_match:
        verb = ms_match.group(1).lower()
        sub_query = _strip_quotes(ms_match.group(2)).strip()
        sub_query = re.sub(r"\s+(?:as\s+)?(?:done|complete|completed|finished)$", "", sub_query, flags=re.I).strip()
        goal_query = ms_match.group(3)
        pool = goals
        if goal_query:
            parent, _ = _find_goal(goal_query.lower(), goals)
            if parent:
                pool = [parent]
        candidates = []
        for g in pool:
            for ms in g.milestones:
                sc = _match_score(ms.title, sub_query.lower())
                if sc > 0:
                    candidates.append((sc, g, ms))
        if not candidates:
            return {
                "reply": "I couldn't find that milestone. Try “What are my goals?” to see your roadmaps.",
                "chips": ["What are my goals?", "Plan my week", "What should I work on now?"],
                "mutations": [],
            }
        candidates.sort(key=lambda x: -x[0])
        if len(candidates) > 1 and candidates[0][0] == candidates[1][0]:
            opts = ", ".join(f"**{c[2].title}**" for c in candidates[:3])
            return {
                "reply": f"Which milestone did you mean: {opts}?",
                "chips": ["What are my goals?", "Plan my week", "What should I work on now?"],
                "mutations": [],
            }
        _, goal, ms = candidates[0]
        if verb == "toggle":
            return {
                "reply": f"Toggled milestone **{ms.title}** on **{goal.title}**.",
                "chips": ["What are my goals?", "What should I work on now?", "Plan my day"],
                "mutations": [{"type": "toggle_milestone", "goalId": goal.id, "milestoneId": ms.id}],
            }
        want_done = not verb.startswith(("undo", "uncomplete", "reopen"))
        if ms.done == want_done:
            state = "already complete" if ms.done else "already open"
            return {
                "reply": f"Milestone **{ms.title}** on **{goal.title}** is {state}.",
                "chips": ["What are my goals?", "What should I work on now?", "Plan my day"],
                "mutations": [],
            }
        return {
            "reply": (
                f"Marked milestone **{ms.title}** {'done' if want_done else 'open'} on **{goal.title}**."
            ),
            "chips": ["What are my goals?", "What should I work on now?", "Plan my day"],
            "mutations": [{"type": "toggle_milestone", "goalId": goal.id, "milestoneId": ms.id}],
        }

    complete_m = re.match(
        r"^(?:mark|set|complete|finish|achieve|close)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+"
        r"(?:as\s+)?(?:complete|completed|done|finished)$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:complete|finish|achieve|close|mark)\s+(?:the\s+|my\s+)?goal\s+(.+)$",
        cmd,
        re.I,
    )
    if complete_m:
        goal, ties = _find_goal(complete_m.group(1).lower(), goals)
        if not goal:
            goal, ties = _find_goal(m, goals)
        if ties:
            opts = ", ".join(f"**{g.title}**" for g in ties[:3])
            return {"reply": f"Which goal did you mean: {opts}?", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        if not goal:
            return {"reply": "I couldn't find that goal.", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        milestones = [
            {"id": ms.id, "title": ms.title, "done": True, "etaWeeks": ms.eta_weeks}
            for ms in goal.milestones
        ]
        if clamp(goal.progress) >= 1 and all(ms.done for ms in goal.milestones):
            return {"reply": f"Goal **{goal.title}** is already complete.", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        return {
            "reply": f"Marked goal **{goal.title}** complete.",
            "chips": ["What are my goals?", "Plan my week", "What should I work on now?"],
            "mutations": [{"type": "update_goal", "id": goal.id, "updates": {"progress": 1.0, "milestones": milestones}}],
        }

    progress_m = re.match(
        r"^(?:set|update|mark)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:progress\s+)?(?:to|at)\s+(\d{1,3})\s*%?$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:set|update)\s+(?:the\s+)?progress\s+(?:of|for|on)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+to\s+(\d{1,3})\s*%?$",
        cmd,
        re.I,
    )
    if progress_m:
        goal, ties = _find_goal(progress_m.group(1).lower(), goals)
        if not goal:
            goal, ties = _find_goal(m, goals)
        if ties:
            return {"reply": "Which goal did you mean?", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        if not goal:
            return {"reply": "I couldn't find that goal.", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        pct = max(0, min(100, int(progress_m.group(2))))
        return {
            "reply": f"Updated **{goal.title}** to **{pct}% complete**.",
            "chips": ["What are my goals?", "What should I work on now?", "Plan my week"],
            "mutations": [{"type": "update_goal", "id": goal.id, "updates": {"progress": pct / 100}}],
        }

    delete_m = re.match(
        r"^(?:delete|remove|drop|discard|archive)\s+(?:the\s+|my\s+)?goal\s+(.+)$",
        cmd,
        re.I,
    )
    if delete_m:
        goal, ties = _find_goal(delete_m.group(1).lower(), goals)
        if not goal:
            goal, ties = _find_goal(m, goals)
        if ties:
            opts = ", ".join(f"**{g.title}**" for g in ties[:3])
            return {"reply": f"Which goal should I remove: {opts}?", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        if not goal:
            return {"reply": "I couldn't find that goal.", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        return {
            "reply": f"Deleted goal **{goal.title}**.",
            "chips": ["What are my goals?", "Plan my week", "What's due today?"],
            "mutations": [{"type": "delete_goal", "id": goal.id}],
        }

    rename_m = re.match(
        r"^(?:rename|retitle)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+to\s+(.+)$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:change|update)\s+(?:the\s+)?(?:title|name)\s+(?:of|for)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+to\s+(.+)$",
        cmd,
        re.I,
    )
    if rename_m:
        goal, ties = _find_goal(rename_m.group(1).lower(), goals)
        if not goal:
            goal, ties = _find_goal(m, goals)
        if ties or not goal:
            return {"reply": "Which goal should I rename?" if ties else "I couldn't find that goal.", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        new_title = _strip_quotes(rename_m.group(2)).strip().rstrip(".!")
        return {
            "reply": f"Renamed goal **{goal.title}** to **{new_title}**.",
            "chips": ["What are my goals?", "Plan my week", "What should I work on now?"],
            "mutations": [{"type": "update_goal", "id": goal.id, "updates": {"title": new_title}}],
        }

    target_m = re.match(
        r"^(?:reschedule|postpone|push|move|delay|change|set|update)\s+(?:the\s+)?(?:target(?:\s+date)?|deadline)\s+"
        r"(?:of|for|on)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:to|for|by)\s+(.+)$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:reschedule|postpone|push|move|delay)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:to|for|until|by)\s+(.+)$",
        cmd,
        re.I,
    )
    if target_m:
        goal, ties = _find_goal(target_m.group(1).lower(), goals)
        if not goal:
            goal, ties = _find_goal(m, goals)
        if ties or not goal:
            return {"reply": "Which goal should I reschedule?" if ties else "I couldn't find that goal.", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        when = _parse_when(cmd, now, default_hour=18)
        if not when["explicit"]:
            return {"reply": "When should I move that goal's target date to?", "chips": ["What are my goals?", "Plan my week", "What's due today?"], "mutations": []}
        target = when["start"]
        if not when["has_time"]:
            target = target.replace(hour=18)
        return {
            "reply": f"Moved goal **{goal.title}** target to **{_date_label(target, now)}**.",
            "chips": ["What are my goals?", "Plan my week", "What should I work on now?"],
            "mutations": [{"type": "update_goal", "id": goal.id, "updates": {"targetDate": target.isoformat()}}],
        }
    return None


_HABIT_ACTION_RE = re.compile(
    r"^(?:i\s+)?(mark|set|complete|finish|check\s+off|tick|log|did|do|done\s+with|undo|unmark|uncheck|skip|reset|clear)\b(.*)$",
    re.I,
)


def _day_key_offset(now: datetime, offset_days: int = 0) -> str:
    return (ensure_aware(now) + timedelta(days=offset_days)).date().isoformat()


def _handle_habit_actions(cmd: str, m: str, now: datetime, habits: list[UserHabit], tasks: list[Task]) -> Optional[dict]:
    if _is_query(m) or re.match(r"^did\s+(?:i|we|you)\b", m):
        return None

    del_m = re.match(
        r"^(?:delete|remove|drop|quit|stop(?:\s+tracking)?)\s+(?:(?:the|my)\s+)?habit\s+(.+)$",
        cmd,
        re.I,
    )
    if del_m:
        target = _strip_quotes(del_m.group(1)).strip()
        habit, ties = _find_habit(target.lower(), habits)
        if not habit:
            habit, ties = _find_habit(m, habits)
        if ties:
            opts = ", ".join(f"**{h.name}**" for h in ties[:3])
            return {"reply": f"Which habit did you mean: {opts}?", "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}
        if not habit:
            return {"reply": "I couldn't find that habit.", "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}
        return {
            "reply": f"Deleted habit **{habit.name}**.",
            "chips": ["How are my habits?", "Plan my day", "What's due today?"],
            "mutations": [{"type": "delete_habit", "id": habit.id}],
        }

    ren_m = re.match(
        r"^(?:rename|retitle)\s+(?:(?:the|my)\s+)?habit\s+(.+?)\s+to\s+(.+)$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:change|update)\s+(?:the\s+)?name\s+(?:of|for)\s+(?:(?:the|my)\s+)?habit\s+(.+?)\s+to\s+(.+)$",
        cmd,
        re.I,
    )
    if ren_m:
        habit, ties = _find_habit(ren_m.group(1).lower(), habits)
        if not habit:
            habit, ties = _find_habit(m, habits)
        if not habit:
            return {"reply": "Which habit should I rename?" if ties else "I couldn't find that habit.", "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}
        new_name = _strip_quotes(ren_m.group(2)).strip().rstrip(".!")
        return {
            "reply": f"Renamed habit **{habit.name}** to **{new_name}**.",
            "chips": ["How are my habits?", "Plan my day", "What's due today?"],
            "mutations": [{"type": "update_habit", "id": habit.id, "updates": {"name": new_name}}],
        }

    freq_m = re.match(
        r"^(?:change|set|update|make)\s+(?:(?:the|my)\s+)?habit\s+(.+?)"
        r"(?:\s+(?:frequency|target|schedule))?\s+to\s+(.+)$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:change|set|update|make)\s+(.+?)\s+habit(?:\s+(?:frequency|target|schedule))?\s+to\s+(.+)$",
        cmd,
        re.I,
    ) or re.match(
        r"^(?:change|set|update|make)\s+(.+?)(?:\s+(?:frequency|target|schedule))?\s+(?:to|as)\s+(.+)$",
        cmd,
        re.I,
    )
    if freq_m:
        freq_text = freq_m.group(2).strip().lower()
        cadence = None
        target = None
        nfreq = re.search(r"(\d{1,2})\s*(?:times?|x|days?)\s*(?:a|per|each)\s*week", freq_text)
        if nfreq:
            cadence, target = "weekly", max(1, min(14, int(nfreq.group(1))))
        elif re.search(r"\b(?:weekdays?|workdays?|mon(?:day)?\s*(?:-|to)\s*fri(?:day)?)\b", freq_text):
            cadence, target = "weekdays", 5
        elif re.search(r"\b(?:weekly|once\s+a\s+week)\b", freq_text):
            cadence, target = "weekly", 1
        elif re.search(r"\b(?:daily|every\s+day|each\s+day)\b", freq_text):
            cadence, target = "daily", 7
        if cadence:
            habit, ties = _find_habit(freq_m.group(1).lower(), habits)
            if not habit:
                habit, ties = _find_habit(m, habits)
            if not habit:
                return {"reply": "Which habit should I update?" if ties else "I couldn't find that habit.", "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}
            return {
                "reply": f"Updated habit **{habit.name}** to **{cadence}** ({target}× per week).",
                "chips": ["How are my habits?", "Plan my day", "What's due today?"],
                "mutations": [{"type": "update_habit", "id": habit.id, "updates": {"cadence": cadence, "targetPerWeek": target}}],
            }
        return None

    explicit_habit = bool(re.search(r"\bhabits?\b", m))
    if not _HABIT_ACTION_RE.match(cmd):
        return None

    if re.search(r"\ball\s+(?:of\s+)?(?:my\s+|the\s+)?habits?\b|\bevery\s+habit\b", m):
        if not habits:
            return {"reply": "You don't have any habits tracked yet.", "chips": ["Start a daily habit to read", "What are my goals?", "Plan my day"], "mutations": []}
        undo = bool(re.search(r"\b(?:undo|unmark|uncheck|skip|not\s+done|missed|didn'?t|didnt|clear|reset)\b", m))
        offset = -1 if re.search(r"\byesterday\b", m) else 0
        day = _day_key_offset(now, offset)
        changed = []
        for h in habits:
            done = day in h.completed
            if done != (not undo):
                changed.append(h)
        if not changed:
            msg = "No habits were marked done for that day." if undo else "All habits are already marked done for that day."
            return {"reply": msg, "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}
        mutations = [
            {"type": "set_habit_done", "id": h.id, "date": day, "done": not undo}
            for h in changed
        ]
        day_word = "yesterday" if offset == -1 else "today"
        verb_word = "Reopened" if undo else "Marked"
        return {
            "reply": f"{verb_word} {len(changed)} habit{'s' if len(changed) != 1 else ''} for {day_word}.",
            "chips": ["How are my habits?", "Plan my day", "What's due today?"],
            "mutations": mutations,
        }

    action_m = _HABIT_ACTION_RE.match(cmd)
    if not action_m:
        return None
    verb = re.sub(r"\s+", " ", action_m.group(1).lower())
    rest = action_m.group(2).strip()
    undo = verb in ("undo", "unmark", "uncheck", "skip", "reset", "clear")
    if re.search(r"\bnot\s+(?:done|complete|completed)\b", rest, re.I):
        undo = True
    rest = re.sub(r"^(?:(?:my|the|a|this|today'?s)\s+)?habits?\b[\s:,-]*", "", rest, flags=re.I)
    rest = re.sub(r"^(?:(?:my|the|a|this|today'?s)\s+)?habits?\b[\s:,-]*", "", rest, flags=re.I)
    offset = 0
    date_m = re.search(r"(?:\s+(?:for|on))?\s+(today|yesterday)\s*$", rest, re.I)
    if date_m:
        offset = -1 if date_m.group(1).lower() == "yesterday" else 0
        rest = rest[: date_m.start()].strip()
    rest = re.sub(r"\s+(?:as\s+)?(?:done|complete|completed|finished|not\s+done|incomplete)\s*$", "", rest, flags=re.I)
    rest = re.sub(r"^(?:as\s+)?(?:done|complete|completed|finished|not\s+done)\b[\s,:-]*", "", rest, flags=re.I)
    target = _strip_quotes(rest).strip().strip(".!")
    target = re.sub(r"\s+", " ", target)

    if not target:
        if len(habits) == 1:
            habit, ties = habits[0], []
        elif not habits:
            return {"reply": "You don't have any habits tracked yet.", "chips": ["Start a daily habit to read", "What are my goals?", "Plan my day"], "mutations": []}
        else:
            return {"reply": "Which habit? " + ", ".join(f"**{h.name}**" for h in habits[:4]) + ".", "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}
    else:
        habit, ties = _find_habit(target.lower(), habits)
        if not habit and explicit_habit:
            habit, ties = _find_habit(m, habits)
        if not habit:
            if not explicit_habit:
                return None
            return {"reply": f"I couldn't find a habit matching “{target}”.", "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}
        if ties:
            opts = ", ".join(f"**{h.name}**" for h in ties[:3])
            return {"reply": f"Which habit did you mean: {opts}?", "chips": ["How are my habits?", "Plan my day", "What's due today?"], "mutations": []}

    if not explicit_habit:
        task_match, _ = _find_task(m, tasks, open_only=True)
        if task_match and _match_score(task_match.title, m) >= _match_score(habit.name, target.lower()):
            return None

    day = _day_key_offset(now, offset)
    is_done = day in habit.completed
    want_done = not undo
    day_word = "yesterday" if offset == -1 else "today"
    if is_done == want_done:
        return {
            "reply": f"Habit **{habit.name}** is already marked {'done' if want_done else 'not done'} for {day_word}.",
            "chips": ["How are my habits?", "Plan my day", "What's due today?"],
            "mutations": [],
        }
    return {
        "reply": f"Marked habit **{habit.name}** {'done' if want_done else 'not done'} for {day_word}.",
        "chips": ["How are my habits?", "Plan my day", "What's due today?"],
        "mutations": [{"type": "set_habit_done", "id": habit.id, "date": day, "done": want_done}],
    }


_EVENT_WORD_RE = re.compile(
    r"\b(?:meeting|meetings|event|events|appointment|appointments|class|lecture|standup|call|sync|"
    r"session|interview|calendar|lunch|dinner|coffee|flight)\b"
)


def _max_score(items, cmd_lower: str) -> int:
    return max(
        (_match_score(getattr(it, "title", None) or getattr(it, "name", ""), cmd_lower) for it in items),
        default=0,
    )


def _handle_event_actions(cmd: str, m: str, now: datetime, events: list[CalendarEvent], tasks: list[Task]) -> Optional[dict]:
    upd = re.match(r"^(?:move|reschedule|shift|push|postpone|change|update|delay)\b(.+)$", cmd, re.I)
    del_cmd = re.match(r"^(?:delete|remove|cancel|drop|discard|clear)\b(.+)$", cmd, re.I)
    if not upd and not del_cmd:
        return None
    if re.search(r"\bgoal\b|\bhabit\b|\bmilestones?\b", m):
        return None
    if re.search(r"\b(around|re-?plan|my day|my week|my schedule)\b", m):
        return None

    event, eties = _find_event(m, events)
    task_score = _max_score(tasks, m)
    event_score = _max_score(events, m)
    event_keyword = bool(_EVENT_WORD_RE.search(m))

    if not event:
        if eties:
            opts = ", ".join(f"**{e.title}**" for e in eties[:3])
            return {"reply": f"Which event did you mean: {opts}?", "chips": ["What's on my calendar?", "Plan my day", "What's due today?"], "mutations": []}
        if event_keyword and task_score < 1000:
            return {
                "reply": "I couldn't find that event on your calendar. Ask “What's on my calendar?” to see upcoming events.",
                "chips": ["What's on my calendar?", "Plan my day", "What's due today?"],
                "mutations": [],
            }
        return None
    if event_score < task_score:
        return None

    if del_cmd:
        return {
            "reply": f"Removed **{event.title}** from your calendar.",
            "chips": ["What's on my calendar?", "Plan my day", "What's due today?"],
            "mutations": [{"type": "delete_event", "id": event.id}],
        }

    when = _parse_when(cmd, now, default_hour=ensure_aware(event.start).hour)
    range_re = re.compile(
        r"\b(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|\bto\b|\buntil\b)\s*"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b",
        re.I,
    )
    if range_re.search(m):
        start, end, _ = _parse_event_range(cmd, now, default_hour=ensure_aware(event.start).hour)
    elif not when["explicit"]:
        return {
            "reply": "When should I move that event to? Try “Move it to tomorrow at 3pm”.",
            "chips": ["What's on my calendar?", "Plan my day", "What's due today?"],
            "mutations": [],
        }
    else:
        old_start = ensure_aware(event.start)
        old_end = ensure_aware(event.end)
        duration = max(timedelta(minutes=15), old_end - old_start)
        start = when["start"]
        if when["has_date"] and not when["has_time"]:
            start = start.replace(hour=old_start.hour, minute=old_start.minute)
        elif when["has_time"] and not when["has_date"]:
            cand = old_start.replace(hour=start.hour, minute=start.minute, second=0, microsecond=0)
            if cand < ensure_aware(now):
                cand = start
            start = cand
        end = start + duration
    return {
        "reply": (
            f"Rescheduled **{event.title}** to **{_date_label(start, now)}**, "
            f"{format_time(start)}–{format_time(end)}."
        ),
        "chips": ["What's on my calendar?", "Plan my day", "When am I free?"],
        "mutations": [
            {"type": "update_event", "id": event.id, "updates": {"start": start.isoformat(), "end": end.isoformat()}}
        ],
    }


def _handle_task_actions_status(cmd: str, m: str, tasks: list[Task]) -> Optional[dict]:
    if _is_query(m):
        return None
    explicit_task = bool(re.search(r"\btasks?\b|\bto-?dos?\b|\bsubtasks?\b", m))

    # --- status: complete / start / reopen ---
    done_m = re.match(r"^(?:mark|set)\s+(.+?)\s+(?:as\s+)?(?:done|completed|complete|finished)$", cmd, re.I)
    if not done_m:
        done_m = re.match(r"^(?:complete|finish|tick\s+off|check\s+off|close)\s+(.+)$", cmd, re.I)
    start_m = re.match(r"^(?:start|begin|work\s+on|focus\s+on)\s+(.+)$", cmd, re.I)
    if not start_m:
        start_m = re.match(r"^(?:mark|set)\s+(.+?)\s+(?:as\s+)?in[ -]?progress$", cmd, re.I)
    reopen_m = re.match(r"^(?:reopen|uncomplete|reset)\s+(?:the\s+)?(?:task\s+)?(.+)$", cmd, re.I)
    missed_m = re.match(r"^(?:mark|set)\s+(.+?)\s+(?:as\s+)?missed$", cmd, re.I)
    if not missed_m:
        missed_m = re.match(r"^(?:mark|set)\s+(.+?)\s+(?:as\s+)?todo$", cmd, re.I)

    if done_m or start_m or reopen_m or missed_m:
        if done_m:
            target = done_m.group(1)
        elif start_m:
            target = start_m.group(1)
        elif reopen_m:
            target = reopen_m.group(1)
        else:
            target = missed_m.group(1)
        target = re.sub(r"^(?:the\s+|my\s+|a\s+)?tasks?\b[\s:,-]*", "", target, flags=re.I).strip()
        target = re.sub(r"\s+(?:as\s+)?(?:done|completed|complete|finished|in[ -]?progress|missed|todo)\s*$", "", target, flags=re.I).strip()
        task, ties = _find_task(target.lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties:
            opts = ", ".join(f"**{t.title}**" for t in ties[:3])
            return {"reply": f"Which task did you mean: {opts}?", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        if not task:
            if explicit_task:
                return {"reply": f"I couldn't find a task matching “{target or cmd}”.", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
            return None
        if done_m:
            if task.status == "done" and clamp(task.progress) >= 1:
                return {"reply": f"Task **{task.title}** is already done.", "chips": ["What's due today?", "What should I work on now?", "Plan my day"], "mutations": []}
            return {
                "reply": f"Marked **{task.title}** done. Nice work.",
                "chips": ["What's due today?", "What should I work on now?", "Plan my day"],
                "mutations": [{"type": "update", "id": task.id, "updates": {"status": "done", "progress": 1}}],
            }
        if start_m:
            if task.status == "in_progress":
                return {"reply": f"**{task.title}** is already in progress.", "chips": ["What should I work on now?", "Plan my day", "What's due today?"], "mutations": []}
            return {
                "reply": f"Started **{task.title}** — marked it in progress.",
                "chips": ["What should I work on now?", "Plan my day", "What's due today?"],
                "mutations": [{"type": "update", "id": task.id, "updates": {"status": "in_progress"}}],
            }
        if reopen_m:
            return {
                "reply": f"Reopened **{task.title}**.",
                "chips": ["Show all tasks", "What should I work on now?", "Plan my day"],
                "mutations": [{"type": "update", "id": task.id, "updates": {"status": "todo", "progress": 0}}],
            }
        status = "missed" if missed_m and re.search(r"\bmissed\b", missed_m.group(0), re.I) else "todo"
        updates = {"status": status}
        if status == "todo":
            updates["progress"] = 0
        return {
            "reply": f"Marked **{task.title}** as {status}.",
            "chips": ["Show all tasks", "What should I work on now?", "Plan my day"],
            "mutations": [{"type": "update", "id": task.id, "updates": updates}],
        }

    # --- rename ---
    ren_m = re.match(r"^(?:rename|retitle)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+to\s+(.+)$", cmd, re.I)
    if not ren_m:
        ren_m = re.match(
            r"^(?:change|update)\s+(?:the\s+)?(?:title|name)\s+(?:of|for)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+to\s+(.+)$",
            cmd,
            re.I,
        )
    if ren_m:
        task, ties = _find_task(ren_m.group(1).lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties or not task:
            return {"reply": "Which task should I rename?" if ties else ("I couldn't find that task." if explicit_task else None), "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []} if (ties or explicit_task) else None
        new_title = _strip_quotes(ren_m.group(2)).strip().rstrip(".!")
        return {
            "reply": f"Renamed **{task.title}** to **{new_title}**.",
            "chips": ["Show all tasks", "What should I work on now?", "Plan my day"],
            "mutations": [{"type": "update", "id": task.id, "updates": {"title": new_title}}],
        }


def _parse_minutes_any(text: str, default: int = 60) -> int:
    m = re.search(r"(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b", text, re.I)
    if not m:
        n = re.search(r"\b(\d{1,3})\b", text)
        if n:
            return max(5, int(n.group(1)))
        return default
    n = float(m.group(1))
    minutes = n * 60 if re.match(r"^(?:hour|hr|h)", m.group(2).lower()) else n
    return max(5, int(round(minutes)))


def _continue_task_actions(cmd: str, m: str, now: datetime, tasks: list[Task]) -> Optional[dict]:
    explicit_task = bool(re.search(r"\btasks?\b|\bto-?dos?\b", m))

    # --- progress ---
    prog_m = (
        re.match(
            r"^(?:set|update|mark)\s+(?:the\s+)?progress\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|at)\s+(\d{1,3})\s*%?$",
            cmd, re.I,
        )
        or re.match(
            r"^(?:set|update|mark)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:progress\s+)?(?:to\s+|at\s+)?(\d{1,3})\s*%\s*(?:progress|done|complete)?$",
            cmd, re.I,
        )
        or re.match(
            r"^(?:set|update|mark)\s+(?:the\s+)?progress\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|at)\s+(\d{1,3})\s*$",
            cmd, re.I,
        )
    )
    if prog_m:
        task, ties = _find_task(prog_m.group(1).lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties:
            opts = ", ".join(f"**{t.title}**" for t in ties[:3])
            return {"reply": f"Which task did you mean: {opts}?", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        if not task:
            return {"reply": "I couldn't find that task.", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        pct = max(0, min(100, int(prog_m.group(2))))
        updates: dict = {"progress": pct / 100}
        if pct >= 100:
            updates["status"] = "done"
        elif pct > 0 and task.status == "todo":
            updates["status"] = "in_progress"
        return {
            "reply": f"Updated **{task.title}** to **{pct}% complete**.",
            "chips": ["What's due today?", "What should I work on now?", "Plan my day"],
            "mutations": [{"type": "update", "id": task.id, "updates": updates}],
        }

    # --- priority ---
    pri_m = (
        re.match(
            r"^(?:set|change|mark|make)\s+(?:the\s+)?priority\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|as)\s+(critical|high|medium|low)(?:\s+priority)?$",
            cmd, re.I,
        )
        or re.match(
            r"^(?:set|change|mark|make)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:priority\s+)?(?:to|as)\s+(critical|high|medium|low)(?:\s+priority)?$",
            cmd, re.I,
        )
        or re.match(
            r"^(?:set|change|mark|make)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(critical|high|medium|low)\s+priority$",
            cmd, re.I,
        )
    )
    if pri_m:
        level = pri_m.group(2).lower()
        task, ties = _find_task(pri_m.group(1).lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties:
            opts = ", ".join(f"**{t.title}**" for t in ties[:3])
            return {"reply": f"Which task did you mean: {opts}?", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        if not task:
            return {"reply": "I couldn't find that task.", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        importance = {"critical": 5, "high": 4, "medium": 3, "low": 2}[level]
        return {
            "reply": f"Set **{task.title}** priority to **{level}**.",
            "chips": ["What should I work on now?", "Show risks", "Plan my day"],
            "mutations": [{"type": "update", "id": task.id, "updates": {"manualPriority": level, "importance": importance}}],
        }

    # --- category ---
    cat_m = re.match(
        r"^(?:set|change|move|update)\s+(?:the\s+)?category\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|into)\s+"
        r"(study|work|personal|health|interview|project|finance|other)\b.*$",
        cmd, re.I,
    ) or re.match(
        r"^(?:set|change|move|update)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:category\s+)?(?:to|into)\s+"
        r"(study|work|personal|health|interview|project|finance|other)\s+category$",
        cmd, re.I,
    )
    if cat_m:
        task, ties = _find_task(cat_m.group(1).lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties or not task:
            return {"reply": "Which task should I update?" if ties else "I couldn't find that task.", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        category = cat_m.group(2).lower()
        return {
            "reply": f"Moved **{task.title}** to the **{category}** category.",
            "chips": ["Show all tasks", "Plan my day", "What's due today?"],
            "mutations": [{"type": "update", "id": task.id, "updates": {"category": category}}],
        }

    # --- estimate ---
    est_m = re.match(
        r"^(?:set|change|update)\s+(?:the\s+)?estimate\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+to\s+(.+)$",
        cmd, re.I,
    ) or re.match(
        r"^(?:set|change|update)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+estimate\s+(?:to|at)\s+(.+)$",
        cmd, re.I,
    )
    if est_m:
        task, ties = _find_task(est_m.group(1).lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties or not task:
            return {"reply": "Which task should I update?" if ties else "I couldn't find that task.", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        minutes = _parse_minutes_any(est_m.group(2))
        return {
            "reply": f"Set **{task.title}** estimate to **{minutes} min**.",
            "chips": ["What should I work on now?", "Plan my day", "What's due today?"],
            "mutations": [{"type": "update", "id": task.id, "updates": {"estimateMin": minutes}}],
        }

    # --- deadline / reschedule ---
    dead_m = re.match(
        r"^(?:reschedule|postpone|push|move|delay|shift|change|update|set)\s+(?:the\s+)?(?:deadline|due\s+date|due)\s+"
        r"(?:of|for|on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+(?:to|for|until|by)\s+(.+)$",
        cmd, re.I,
    ) or re.match(
        r"^(?:reschedule|postpone|push|move|delay|shift|change|update|set)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+?)\s+"
        r"(?:deadline|due\s+date)?\s*(?:to|until|for|by)\s+(.+)$",
        cmd, re.I,
    )
    if dead_m:
        task, ties = _find_task(dead_m.group(1).lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties:
            opts = ", ".join(f"**{t.title}**" for t in ties[:3])
            return {"reply": f"Which task did you mean: {opts}?", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        if not task:
            if explicit_task:
                return {"reply": "I couldn't find that task.", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
            return None
        when = _parse_when(cmd, now, default_hour=18)
        new_deadline = None
        if when["explicit"]:
            new_deadline = when["start"]
        else:
            delta_m = re.search(r"\b(?:by|for)\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|days?|weeks?)\b", m)
            if delta_m:
                amount = float(delta_m.group(1))
                unit = delta_m.group(2)
                if unit.startswith("h"):
                    delta = timedelta(hours=amount)
                elif unit.startswith("week"):
                    delta = timedelta(weeks=amount)
                else:
                    delta = timedelta(days=amount)
                new_deadline = ensure_aware(task.deadline) + delta
        if new_deadline is None:
            return {
                "reply": "When should I reschedule it to? Try “Move it to Friday at 3pm”.",
                "chips": ["Show all tasks", "Plan my day", "What's due today?"],
                "mutations": [],
            }
        return {
            "reply": f"Rescheduled **{task.title}** — now due **{_due_label(new_deadline, now)}**.",
            "chips": ["What should I work on now?", "Show risks", "Plan my day"],
            "mutations": [{"type": "update", "id": task.id, "updates": {"deadline": new_deadline.isoformat()}}],
        }

    # --- delete ---
    del_m = re.match(r"^(?:delete|remove|drop|discard|trash|cancel)\s+(.+)$", cmd, re.I)
    if del_m:
        if re.search(r"\bgoal\b|\bhabit\b|\bmilestones?\b|\bsubtasks?\b", m):
            return None
        target = re.sub(r"^(?:the\s+|my\s+|a\s+)?tasks?\b[\s:,-]*", "", del_m.group(1), flags=re.I).strip()
        target = re.sub(r"\s+(?:task|permanently|now)\s*$", "", target, flags=re.I).strip()
        task, ties = _find_task(target.lower(), tasks, open_only=False)
        if not task:
            task, ties = _find_task(m, tasks, open_only=False)
        if ties:
            opts = ", ".join(f"**{t.title}**" for t in ties[:3])
            return {"reply": f"Which task should I delete: {opts}?", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        if not task:
            return {"reply": f"I couldn't find a task matching “{target}”.", "chips": ["Show all tasks", "Plan my day", "What's due today?"], "mutations": []}
        return {
            "reply": f"Deleted task **{task.title}**.",
            "chips": ["Show all tasks", "Plan my day", "What's due today?"],
            "mutations": [{"type": "delete", "id": task.id}],
        }
    return None


def _handle_task_actions(cmd: str, m: str, now: datetime, tasks: list[Task]) -> Optional[dict]:
    result = _handle_task_actions_status(cmd, m, tasks)
    if result is not None:
        return result
    return _continue_task_actions(cmd, m, now, tasks)


def handle_action(
    message: str,
    tasks: list[Task],
    events: list[CalendarEvent],
    now: datetime,
    *,
    goals: Optional[list[UserGoal]] = None,
    habits: Optional[list[UserHabit]] = None,
    settings: Optional[dict] = None,
    pinned_blocks: Optional[list] = None,
) -> Optional[dict]:
    """Return an action result (reply + mutations) or None when not an imperative command."""
    raw = _norm_cmd(message)
    if not raw:
        return None
    m = raw.lower()
    tasks = tasks or []
    events = events or []
    goals = goals or []
    habits = habits or []
    pinned_blocks = pinned_blocks or []

    for handler in (
        lambda: _handle_task_create(raw, m, now),
        lambda: _handle_subtasks(raw, m, tasks),
        lambda: _handle_breakdown(raw, m, tasks, now),
        lambda: _handle_goal_create(raw, m, now),
        lambda: _handle_habit_create(raw, m, now),
        lambda: _handle_event_create(raw, m, now),
        lambda: _handle_settings(raw, m, now),
        lambda: _handle_navigate(raw, m),
        lambda: _handle_sync(m),
        lambda: _handle_pin(raw, m, now, tasks, pinned_blocks),
        lambda: _handle_goal_actions(raw, m, now, goals),
        lambda: _handle_habit_actions(raw, m, now, habits, tasks),
        lambda: _handle_event_actions(raw, m, now, events, tasks),
        lambda: _handle_task_actions(raw, m, now, tasks),
    ):
        try:
            result = handler()
        except Exception:
            result = None
        if result is not None:
            return result
    return None
