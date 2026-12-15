"""Task-analysis engine (Python port) — AI task creation."""
from __future__ import annotations

import re
from datetime import datetime, timedelta

from app.schemas import TaskDraft, Task, Subtask, CalendarEvent, AnalyzeResponse
from app.intelligence.priority import (
    compute_priority,
    ensure_aware,
    format_date,
    format_time,
    js_num,
    js_round,
)
from app.intelligence.risk import compute_risk

DIFFICULTY_MULT = {"easy": 1.1, "medium": 1.28, "hard": 1.55}

TEMPLATES = {
    "study": [("Review the requirements", .15), ("Outline your approach", .2), ("Do the core work", .4), ("Check & test", .15), ("Finalize & submit", .1)],
    "interview": [("Review the key concepts", .25), ("Solve practice problems", .4), ("Review your mistakes", .2), ("Do a timed mock run", .15)],
    "project": [("Scope & plan the work", .15), ("Build the core", .45), ("Handle edge cases & polish", .25), ("Test & ship", .15)],
    "reading": [("Skim & set reading goals", .15), ("Read deeply and take notes", .6), ("Summarize the takeaways", .25)],
    "work": [("Gather context", .25), ("Draft the work", .5), ("Review & send", .25)],
    "generic": [("Break down the work", .2), ("Do the main part", .55), ("Review & wrap up", .25)],
}


def adjust_estimate(estimate_min: int, difficulty: str) -> int:
    return int(js_round(estimate_min * DIFFICULTY_MULT[difficulty] / 5) * 5)


def _template_key(draft: TaskDraft) -> str | None:
    t = f"{draft.title} {draft.description or ''}".lower()
    if draft.estimate_min <= 25 or re.search(r"\b(pay|bill|email|call|text|book|renew|reply)\b", t):
        return None
    if re.search(r"\b(read|chapter|book|paper|article)\b", t):
        return "reading"
    if re.search(r"\b(interview|dsa|leetcode|mock|dp|algorithms?)\b", t):
        return "interview"
    if re.search(r"\b(build|ship|app|feature|deploy|mvp|prototype|design)\b", t):
        return "project"
    if draft.category in ("interview", "project", "study", "work"):
        return draft.category
    return "generic"


def suggest_subtasks(draft: TaskDraft, adjusted_min: int) -> list[Subtask]:
    key = _template_key(draft)
    if not key:
        return []
    return [
        Subtask(
            id=f"sub-{i}-{js_round(frac * 1000)}",
            title=title,
            done=False,
            estimate_min=max(10, js_round(adjusted_min * frac / 5) * 5),
        )
        for i, (title, frac) in enumerate(TEMPLATES[key])
    ]


def suggest_milestones(goal_title: str) -> list[dict]:
    t = goal_title.lower()
    if re.search(r"\b(intern|internship|job|swe|faang|google|placement|offer)\b", t):
        return [
            {"title": "Finish DSA patterns (arrays → graphs)", "eta_weeks": 4},
            {"title": "System design fundamentals", "eta_weeks": 3},
            {"title": "Ship 2 portfolio projects", "eta_weeks": 4},
            {"title": "Polish resume & LinkedIn", "eta_weeks": 1},
            {"title": "10 mock interviews", "eta_weeks": 4},
        ]
    if re.search(r"\b(fit|gym|weight|muscle|run|marathon|health)\b", t):
        return [
            {"title": "Set baseline & training plan", "eta_weeks": 1},
            {"title": "Build the habit (4 sessions/week)", "eta_weeks": 4},
            {"title": "Progressive overload block", "eta_weeks": 6},
            {"title": "Deload & reassess", "eta_weeks": 1},
        ]
    if re.search(r"\b(launch|startup|product|users|saas|app|business)\b", t):
        return [
            {"title": "Validate the problem", "eta_weeks": 1},
            {"title": "Ship an MVP", "eta_weeks": 3},
            {"title": "Get first 10 users", "eta_weeks": 2},
            {"title": "Iterate on feedback", "eta_weeks": 3},
            {"title": "Public launch", "eta_weeks": 1},
        ]
    if re.search(r"\b(learn|language|japanese|spanish|guitar|piano|skill)\b", t):
        return [
            {"title": "Learn the fundamentals", "eta_weeks": 3},
            {"title": "Daily practice habit", "eta_weeks": 6},
            {"title": "Build something real with it", "eta_weeks": 3},
            {"title": "Reach conversational / intermediate", "eta_weeks": 6},
        ]
    if re.search(r"\b(exam|test|gre|gate|sat|score|grade)\b", t):
        return [
            {"title": "Diagnose weak areas", "eta_weeks": 1},
            {"title": "Cover the full syllabus", "eta_weeks": 5},
            {"title": "Timed practice papers", "eta_weeks": 3},
            {"title": "Final revision", "eta_weeks": 1},
        ]
    return [
        {"title": "Break the goal into phases", "eta_weeks": 1},
        {"title": "Build momentum with quick wins", "eta_weeks": 3},
        {"title": "Do the core work", "eta_weeks": 5},
        {"title": "Review & finish strong", "eta_weeks": 2},
    ]


def suggest_best_slot(
    draft: TaskDraft,
    events: list[CalendarEvent],
    now: datetime,
    target_min: int,
) -> dict | None:
    """Scan free time day-by-day and return the first slot that fits a first chunk."""
    now = ensure_aware(now)
    deadline = ensure_aware(draft.deadline)
    if deadline <= now:
        return None

    day_start, day_end = 8, 22
    need = min(target_min, 90)
    step = timedelta(minutes=30)
    preferred_hour = 19 if draft.category == "interview" else 9 if draft.category == "study" else 10

    for day_idx in range(30):
        base = now + timedelta(days=day_idx)
        for hour in range(day_start, day_end + 1):
            for minute in (0, 30):
                slot_start = base.replace(hour=hour, minute=minute, second=0, microsecond=0)
                if slot_start < now + step:
                    continue
                end = slot_start + timedelta(minutes=need)
                if end > deadline:
                    return None
                window_end = base.replace(hour=day_end, minute=0, second=0, microsecond=0)
                if end > window_end:
                    continue
                clash = False
                for event in events:
                    es = ensure_aware(event.start)
                    ee = ensure_aware(event.end)
                    if slot_start < ee and end > es:
                        clash = True
                        break
                if clash:
                    continue

                if day_idx == 0:
                    day_label = "today"
                elif day_idx == 1:
                    day_label = "tomorrow"
                else:
                    day_label = format_date(slot_start)
                near = abs(hour - preferred_hour) <= 2
                suffix = " — your best window for this" if near else ""
                label = f"{day_label} at {format_time(slot_start)}{suffix}"
                return {"start": slot_start, "label": label}
    return None


def analyze_task(
    draft: TaskDraft,
    events: list[CalendarEvent],
    now: datetime,
    day_start: int = 8,
    day_end: int = 22,
) -> AnalyzeResponse:
    now = ensure_aware(now)
    adjusted = adjust_estimate(draft.estimate_min, draft.difficulty)
    delta = js_round((adjusted - draft.estimate_min) / draft.estimate_min * 100) if draft.estimate_min else 0
    subtasks = suggest_subtasks(draft, adjusted)

    synthetic = Task(
        id="draft", title=draft.title or "Untitled task", description=draft.description,
        category=draft.category, difficulty=draft.difficulty, estimate_min=adjusted,
        deadline=draft.deadline, status="todo", progress=0, subtasks=subtasks, importance=draft.importance,
        created_at=now,
    )
    priority = compute_priority(synthetic, now)
    risk = compute_risk(synthetic, now, events, day_start, day_end)
    best_slot = suggest_best_slot(draft, events, now, adjusted)

    notes = []
    if delta > 0:
        notes.append(
            f"Similar {draft.difficulty} tasks tend to run ~{delta}% over — "
            f"I've planned for {js_num(js_round(adjusted / 60, 1))}h."
        )
    if risk.risk >= 55:
        notes.append(f"⚠️ {js_num(risk.risk)}% miss risk. {risk.recommendation}")
    if best_slot:
        notes.append(f"Best time to start: {best_slot['label']}.")
    if subtasks:
        notes.append(f"Split into {len(subtasks)} steps so you can start small.")

    return AnalyzeResponse(
        priority=priority,
        risk=risk,
        adjusted_estimate_min=adjusted,
        estimate_delta_pct=delta,
        subtasks=subtasks,
        best_slot_label=best_slot["label"] if best_slot else None,
        best_slot_start=best_slot["start"] if best_slot else None,
        notes=notes,
    )
