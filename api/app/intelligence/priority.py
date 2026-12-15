"""Priority engine (Python port of the frontend engine)."""
from __future__ import annotations

import math
from datetime import datetime, timezone

from app.schemas import Task, PriorityResult, PriorityFactor

URGENCY_HORIZON_H = 120.0

CATEGORY_WEIGHT = {
    "interview": 1.0, "work": 0.85, "project": 0.8, "study": 0.75,
    "finance": 0.9, "health": 0.6, "personal": 0.5, "other": 0.5,
}
DIFFICULTY_WEIGHT = {"easy": 0.4, "medium": 0.65, "hard": 0.95}


def clamp(n: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, n))


def ensure_aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def js_round(n: float, dp: int = 0) -> int | float:
    """Match JavaScript's Math.round (half toward +infinity) instead of Python's
    banker's rounding, so backend numbers line up with the frontend engine."""
    factor = 10 ** dp
    rounded = math.floor(float(n) * factor + 0.5) / factor
    return int(rounded) if dp == 0 else rounded


def js_num(n: float) -> str:
    """Format a number the way JavaScript template strings do (no trailing .0)."""
    value = float(n)
    if value.is_integer():
        return str(int(value))
    return format(value, ".12g")


def format_duration(minutes: float) -> str:
    """Format minutes as '1h 30m' / '45m' (mirrors web/lib/utils.ts)."""
    hours = math.floor(minutes / 60)
    mins = js_round(minutes % 60)
    if hours == 0:
        return f"{mins}m"
    if mins == 0:
        return f"{hours}h"
    return f"{hours}h {mins}m"


def format_time(dt: datetime) -> str:
    """Format a datetime as '9:30 AM' in the datetime's own timezone."""
    dt = ensure_aware(dt)
    hour = dt.hour % 12 or 12
    meridiem = "AM" if dt.hour < 12 else "PM"
    return f"{hour}:{dt.minute:02d} {meridiem}"


def format_date(dt: datetime) -> str:
    """Format a datetime as 'Mon, Jul 7'."""
    dt = ensure_aware(dt)
    return f"{dt.strftime('%a, %b')} {dt.day}"


def hours_until(deadline: datetime, now: datetime) -> float:
    return (ensure_aware(deadline) - ensure_aware(now)).total_seconds() / 3600.0


def work_remaining_min(task: Task) -> float:
    return max(0.0, task.estimate_min * (1 - clamp(task.progress)))


def compute_priority(
    task: Task,
    now: datetime,
    workload_hours: float | None = None,
) -> PriorityResult:
    hours_left = hours_until(task.deadline, now)
    work_h = work_remaining_min(task) / 60.0
    overdue = hours_left <= 0

    urgency = 1.0 if overdue else clamp((URGENCY_HORIZON_H - hours_left) / URGENCY_HORIZON_H)

    cat_w = CATEGORY_WEIGHT.get(task.category, 0.5)
    diff_w = DIFFICULTY_WEIGHT[task.difficulty]
    declared = (task.importance / 5) if task.importance else (cat_w + diff_w) / 2
    importance = clamp(0.55 * cat_w + 0.25 * diff_w + 0.2 * declared)

    effort = clamp(work_h / 8)

    runway = max(hours_left, 0.25)
    workload_penalty = clamp(workload_hours / 12) * 0.3 if workload_hours else 0.0
    tightness = 1.0 if overdue else clamp(work_h / runway + workload_penalty)

    composite = 0.42 * urgency + 0.24 * importance + 0.14 * effort + 0.2 * tightness
    score = js_round(clamp(composite) * 100)
    if overdue:
        score = max(score, 82)
    if tightness > 0.95:
        score = max(score, 70)

    priority = _band(score)

    factors = sorted(
        [
            PriorityFactor(label="Urgency", weight=js_round(urgency * 100), detail=_urgency_detail(hours_left, overdue)),
            PriorityFactor(label="Importance", weight=js_round(importance * 100), detail=f"{task.category} · {task.difficulty}"),
            PriorityFactor(label="Effort left", weight=js_round(effort * 100), detail=f"{js_num(js_round(work_h, 1))}h remaining"),
            PriorityFactor(label="Tightness", weight=js_round(tightness * 100), detail=_tightness_detail(work_h, runway, overdue)),
        ],
        key=lambda f: f.weight,
        reverse=True,
    )

    return PriorityResult(priority=priority, score=score, reason=_reason(priority, factors, overdue), factors=factors)


def _band(score: float) -> str:
    if score >= 75:
        return "critical"
    if score >= 55:
        return "high"
    if score >= 35:
        return "medium"
    return "low"


def _urgency_detail(hours_left: float, overdue: bool) -> str:
    if overdue:
        return f"overdue by {abs(js_round(hours_left))}h"
    if hours_left < 24:
        return f"due in {js_round(hours_left)}h"
    return f"due in {js_round(hours_left / 24)}d"


def _tightness_detail(work_h: float, runway: float, overdue: bool) -> str:
    if overdue:
        return "past deadline"
    ratio = work_h / runway
    if ratio >= 1:
        return "needs more time than is left"
    if ratio >= 0.6:
        return "little slack"
    return "comfortable slack"


def _reason(priority: str, factors: list[PriorityFactor], overdue: bool) -> str:
    top, second = factors[0], factors[1]
    if overdue:
        return f"Marked {priority.upper()} — this is past its deadline and still unfinished. Clear it first or renegotiate."
    lead = {"critical": "Critical", "high": "High priority", "medium": "Medium priority", "low": "Low priority"}[priority]
    return f"{lead} — driven mainly by {top.label.lower()} ({top.detail}), with {second.label.lower()} ({second.detail}) reinforcing it."
