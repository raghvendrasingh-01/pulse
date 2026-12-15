"""AI routes — the endpoints the Next.js frontend calls. All are stateless:
tasks/events come in the request body, so they work with or without a DB."""
from __future__ import annotations

from datetime import datetime, timezone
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
from app.intelligence.priority import ensure_aware, format_time
from app.llm import llm_reply_with_tools

router = APIRouter(prefix="/ai", tags=["ai"])


def _now(dt: datetime | None) -> datetime:
    return ensure_aware(dt) if dt else datetime.now(timezone.utc)


def _context(req: ChatRequest, now: datetime) -> str:
    header = (
        f"The current date and time is {now.isoformat()}. "
        "Resolve all relative dates (e.g. 'tomorrow', 'next week') against this, "
        "and always output deadlines as full ISO 8601 datetimes.\n\n"
    )
    lines = []
    for t in req.tasks[:12]:
        p = compute_priority(t, now)
        r = compute_risk(t, now, req.events)
        # Include the id so update/delete tool calls can target the right task.
        lines.append(
            f"- [{t.id}] {t.title} · {p.priority} priority · {r.risk}% miss-risk · due {t.deadline.isoformat()}"
        )
    body = "Tasks:\n" + "\n".join(lines) if lines else "No tasks yet."

    events = sorted(req.events, key=lambda e: ensure_aware(e.start))[:10]
    if events:
        event_lines = [
            f"- {e.title} · {format_time(e.start)}–{format_time(e.end)} on {ensure_aware(e.start).date().isoformat()}"
            for e in events
        ]
        body += "\n\nCalendar events:\n" + "\n".join(event_lines)
    return header + body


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
    )
    gpt, mutations = await llm_reply_with_tools(req.message, _context(req, now))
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
