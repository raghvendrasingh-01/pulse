"""Higher-level insights (Python port of web/lib/intelligence/insights.ts).

Productivity score, overload/burnout detection, daily briefing, and the
proactive AI suggestion feed shown on the dashboard.
"""
from __future__ import annotations

from datetime import datetime, timezone

from app.schemas import (
    Task,
    CalendarEvent,
    ProductivityDay,
    ProductivityScore,
    OverloadResult,
    AiSuggestion,
)
from app.intelligence.priority import (
    clamp,
    compute_priority,
    ensure_aware,
    js_num,
    js_round,
    work_remaining_min,
)
from app.intelligence.risk import compute_risk


def compute_productivity_score(
    tasks: list[Task],
    history: list[ProductivityDay],
    now: datetime | None = None,
) -> ProductivityScore:
    now = ensure_aware(now or datetime.now(timezone.utc))
    open_tasks = [t for t in tasks if t.status != "done"]
    on_track = sum(1 for t in open_tasks if compute_risk(t, now).risk < 55)
    track_ratio = (on_track / len(open_tasks)) if open_tasks else 1.0

    recent = history[-7:]
    avg = (sum(d.score for d in recent) / len(recent)) if recent else 70.0
    prev = history[-14:-7]
    prev_avg = (sum(d.score for d in prev) / len(prev)) if prev else avg

    score = js_round(clamp(0.55 * (avg / 100) + 0.45 * track_ratio) * 100)
    delta = js_round(avg - prev_avg)
    label = "Excellent" if score >= 80 else "Solid" if score >= 65 else "Slipping" if score >= 45 else "At risk"
    return ProductivityScore(score=score, delta=delta, label=label)


def detect_overload(
    tasks: list[Task],
    events: list[CalendarEvent],
    now: datetime | None = None,
) -> OverloadResult:
    now = ensure_aware(now or datetime.now(timezone.utc))
    today = now.date()
    meeting_hours = js_round(
        sum(
            (ensure_aware(e.end) - ensure_aware(e.start)).total_seconds() / 3600
            for e in events
            if ensure_aware(e.start).date() == today
        ),
        1,
    )
    due_soon = [
        t for t in tasks
        if t.status != "done"
        and (ensure_aware(t.deadline) - now).total_seconds() < 36 * 3600
    ]
    task_hours = js_round(
        sum(work_remaining_min(t) / 60 for t in due_soon),
        1,
    )
    committed_hours = js_round(meeting_hours + task_hours, 1)
    overloaded = committed_hours > 10 or meeting_hours > 5
    if overloaded:
        message = (
            f"Heads up — {js_num(committed_hours)}h of committed work today "
            f"({js_num(meeting_hours)}h in meetings). That's above a sustainable load. "
            "Protect one block and consider pushing a low-priority item."
        )
    else:
        message = (
            f"Balanced day: ~{js_num(committed_hours)}h committed. "
            "You have room to go deep on what matters."
        )
    return OverloadResult(
        overloaded=overloaded,
        committed_hours=committed_hours,
        meeting_hours=meeting_hours,
        message=message,
    )


def generate_briefing(
    tasks: list[Task],
    events: list[CalendarEvent],
    now: datetime | None = None,
) -> str:
    now = ensure_aware(now or datetime.now(timezone.utc))
    today = now.date()
    meetings = sum(1 for e in events if ensure_aware(e.start).date() == today)
    open_tasks = [t for t in tasks if t.status != "done"]
    risky = sorted(
        ((t, compute_risk(t, now, events)) for t in open_tasks),
        key=lambda x: -x[1].risk,
    )
    top_risk = risky[0] if risky else None

    parts: list[str] = []
    if meetings:
        parts.append(
            f"You have {meetings} {'event' if meetings == 1 else 'events'} and "
            f"{len(open_tasks)} open {'task' if len(open_tasks) == 1 else 'tasks'} today."
        )
    else:
        parts.append(
            f"{len(open_tasks)} open {'task' if len(open_tasks) == 1 else 'tasks'} "
            "and a clear calendar — a good day to go deep."
        )
    if top_risk and top_risk[1].risk >= 55:
        parts.append(
            f"**{top_risk[0].title}** is your biggest risk at {js_num(top_risk[1].risk)}% — I'd start there."
        )
    elif top_risk:
        parts.append(
            f"Nothing is in the danger zone. Stay ahead of **{top_risk[0].title}**."
        )
    return " ".join(parts)


def generate_suggestions(
    tasks: list[Task],
    events: list[CalendarEvent],
    history: list[ProductivityDay],
    now: datetime | None = None,
) -> list[AiSuggestion]:
    now = ensure_aware(now or datetime.now(timezone.utc))
    out: list[AiSuggestion] = []

    # 1) Riskiest deadline
    risky = sorted(
        ((t, compute_risk(t, now, events)) for t in tasks if t.status != "done"),
        key=lambda x: -x[1].risk,
    )
    top_risk = risky[0] if risky else None
    if top_risk and top_risk[1].risk >= 55:
        out.append(
            AiSuggestion(
                id="sg-risk",
                kind="risk",
                title=f"{top_risk[0].title} is at {js_num(top_risk[1].risk)}% miss risk",
                body=f"{top_risk[1].message} {top_risk[1].recommendation}",
                created_at=now,
                cta="Rescue this deadline",
            )
        )

    # 2) Overload / burnout
    load = detect_overload(tasks, events, now)
    if load.overloaded:
        out.append(
            AiSuggestion(
                id="sg-load",
                kind="burnout",
                title="Your day is overloaded",
                body=load.message,
                created_at=now,
                cta="Rebalance my day",
            )
        )

    # 3) Best focus window
    out.append(
        AiSuggestion(
            id="sg-focus",
            kind="focus",
            title="Your peak focus window is 9–11 AM",
            body=(
                "Based on when you complete the most work, I've reserved deep-work blocks "
                "in the morning for your hardest tasks."
            ),
            created_at=now,
            cta="Use this window",
        )
    )

    # 4) Momentum / insight
    top_task = sorted(
        ((t, compute_priority(t, now)) for t in tasks if t.status != "done"),
        key=lambda x: -x[1].score,
    )
    if top_task:
        out.append(
            AiSuggestion(
                id="sg-next",
                kind="insight",
                title=f'Do "{top_task[0][0].title}" first today',
                body=top_task[0][1].reason,
                created_at=now,
                cta="Start now",
            )
        )

    return out[:4]
