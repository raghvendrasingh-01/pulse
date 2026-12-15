"""AI routes — the endpoints the Next.js frontend calls. All are stateless:
tasks/events come in the request body, so they work with or without a DB."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter

from app.schemas import (
    ChatRequest,
    ChatResponse,
    AnalyzeRequest,
    AnalyzeResponse,
    ScheduleRequest,
    ScheduleResponse,
    ScheduleRangeRequest,
    ScheduleRangeResponse,
    GoalPlanRequest,
    GoalPlanResponse,
    InsightsRequest,
    InsightsResponse,
    Mutation,
)
from app.intelligence import (
    plan_from_message,
    analyze_task,
    generate_schedule,
    generate_range,
    compute_priority,
    compute_risk,
    suggest_milestones,
    compute_productivity_score,
    detect_overload,
    generate_briefing,
    generate_suggestions,
)
from app.intelligence.priority import (
    clamp,
    ensure_aware,
    format_date,
    format_duration,
    format_time,
    js_num,
    js_round,
    work_remaining_min,
)
from app.llm import llm_reply_with_tools

router = APIRouter(prefix="/ai", tags=["ai"])


def _now(dt: datetime | None) -> datetime:
    return ensure_aware(dt) if dt else datetime.now(timezone.utc)


def _truncate(text: str, max_len: int) -> str:
    return text if len(text) <= max_len else text[: max_len - 1] + "…"


def _context(req: ChatRequest, now: datetime) -> str:
    header = (
        f"The current date and time is {now.isoformat()}. "
        "Resolve all relative dates (e.g. 'tomorrow', 'next week') against this, "
        "and always output deadlines as full ISO 8601 datetimes."
    )
    parts: list[str] = [header]

    tasks = sorted(
        req.tasks,
        key=lambda t: (
            0 if t.status not in ("done", "missed") else 1,
            ensure_aware(t.deadline),
        ),
    )
    if tasks:
        lines = []
        for t in tasks[:30]:
            p = compute_priority(t, now)
            r = compute_risk(t, now, req.events)
            pct = int(js_round(clamp(t.progress) * 100))
            rem = format_duration(work_remaining_min(t))
            subs = t.subtasks or []
            sub = f" · subtasks {sum(1 for s in subs if s.done)}/{len(subs)}" if subs else ""
            desc = f' · "{_truncate(t.description, 140)}"' if t.description else ""
            lines.append(
                f"- [{t.id}] {t.title} · status {t.status} · {pct}% done · "
                f"{p.priority} priority ({js_num(p.score)}/100) · "
                f"{js_num(r.risk)}% miss risk ({r.level}) · due {ensure_aware(t.deadline).isoformat()} · "
                f"~{rem} work left · {t.category}/{t.difficulty}{sub}{desc}"
            )
        parts.append(f"Tasks ({len(req.tasks)} total):\n" + "\n".join(lines))
    else:
        parts.append("No tasks yet.")

    upcoming = sorted(
        (e for e in req.events if ensure_aware(e.end) >= now - timedelta(hours=12)),
        key=lambda e: ensure_aware(e.start),
    )[:16]
    if upcoming:
        event_lines = [
            f"- {e.title} · {format_date(e.start)}, {format_time(e.start)}–{format_time(e.end)}"
            f"{f' · at {e.location}' if e.location else ''}"
            for e in upcoming
        ]
        parts.append("Calendar events:\n" + "\n".join(event_lines))
    else:
        parts.append("Calendar: no upcoming events.")

    if req.goals:
        goal_lines = []
        for g in req.goals[:10]:
            pct = int(js_round(clamp(g.progress) * 100))
            done = sum(1 for m in g.milestones if m.done)
            nxt = next((m for m in g.milestones if not m.done), None)
            target = f" · target {ensure_aware(g.target_date).isoformat()}" if g.target_date else ""
            next_part = f" · next: {nxt.title}" if nxt else ""
            goal_lines.append(
                f"- {g.title} · {pct}% complete · milestones {done}/{len(g.milestones)}{next_part}{target}"
            )
        parts.append("Goals:\n" + "\n".join(goal_lines))

    if req.habits:
        today_key = now.date().isoformat()
        recent_start = (now - timedelta(days=6)).date().isoformat()
        habit_lines = []
        for h in req.habits[:12]:
            done_today = today_key in h.completed
            recent = sum(1 for d in h.completed if recent_start <= d <= today_key)
            habit_lines.append(
                f"- {h.name} · {'done today' if done_today else 'not done today'} · "
                f"{recent}/7 days · target {h.target_per_week}/week"
            )
        parts.append("Habits:\n" + "\n".join(habit_lines))

    if req.productivity:
        recent = req.productivity[-7:]
        avg = js_round(sum(d.score for d in recent) / len(recent))
        parts.append(f"Productivity (last {len(recent)} days): average score {js_num(avg)}/100.")

    return "\n\n".join(parts)


@router.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest) -> ChatResponse:
    now = _now(req.now)
    result = plan_from_message(
        req.message,
        req.tasks,
        req.events,
        now,
        date=req.date,
        pinned_blocks=req.pinned_blocks,
        day_start_hour=req.day_start_hour,
        day_end_hour=req.day_end_hour,
        max_focus_min=req.max_focus_min,
        break_min=req.break_min,
        history=req.history,
        goals=req.goals,
        habits=req.habits,
        productivity=req.productivity,
    )
    gpt, mutations = await llm_reply_with_tools(
        req.message, _context(req, now), history=req.history
    )
    valid_mutations: list[Mutation] = []
    for m in mutations:
        try:
            valid_mutations.append(Mutation.model_validate(m))
        except Exception:
            continue
    return ChatResponse(
        reply=gpt or result["reply"],
        chips=result.get("chips", []),
        schedule=result.get("schedule"),
        mutations=valid_mutations,
    )


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze(req: AnalyzeRequest) -> AnalyzeResponse:
    return analyze_task(
        req.draft,
        req.events,
        _now(req.now),
        req.day_start_hour,
        req.day_end_hour,
    )


@router.post("/schedule", response_model=ScheduleResponse)
async def schedule(req: ScheduleRequest) -> ScheduleResponse:
    now = _now(req.now)
    res = generate_schedule(
        req.tasks,
        req.events,
        now,
        date=req.date,
        pinned_blocks=req.pinned_blocks,
        day_start=req.day_start_hour,
        day_end=req.day_end_hour,
        max_focus=req.max_focus_min,
        break_min=req.break_min,
    )
    return ScheduleResponse(blocks=res["blocks"], unplaced=res["unplaced"])


@router.post("/schedule/range", response_model=ScheduleRangeResponse)
async def schedule_range(req: ScheduleRangeRequest) -> ScheduleRangeResponse:
    now = _now(req.now)
    res = generate_range(
        req.tasks,
        req.events,
        now,
        days=req.days,
        pinned_blocks=req.pinned_blocks,
        day_start=req.day_start_hour,
        day_end=req.day_end_hour,
        max_focus=req.max_focus_min,
        break_min=req.break_min,
    )
    return ScheduleRangeResponse(days=res["days"], unplaced=res["unplaced"])


@router.post("/goal-plan", response_model=GoalPlanResponse)
async def goal_plan(req: GoalPlanRequest) -> GoalPlanResponse:
    return GoalPlanResponse(milestones=suggest_milestones(req.title))


@router.post("/insights", response_model=InsightsResponse)
async def insights(req: InsightsRequest) -> InsightsResponse:
    now = _now(req.now)
    return InsightsResponse(
        productivity=compute_productivity_score(req.tasks, req.history, now),
        overload=detect_overload(req.tasks, req.events, now),
        briefing=generate_briefing(req.tasks, req.events, now),
        suggestions=generate_suggestions(req.tasks, req.events, req.history, now),
    )
