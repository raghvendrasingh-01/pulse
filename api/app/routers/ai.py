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
            sub = ""
            if subs:
                sub_bits = ", ".join(
                    f"[{s.id}] {s.title}{' ✓' if s.done else ''}" for s in subs[:5]
                )
                if len(subs) > 5:
                    sub_bits += f", +{len(subs) - 5} more"
                sub = f" · subtasks {sum(1 for s in subs if s.done)}/{len(subs)} ({sub_bits})"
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
            f"- [{e.id}] {e.title} · {format_date(e.start)}, {format_time(e.start)}–{format_time(e.end)}"
            f"{f' · at {e.location}' if e.location else ''} · {e.kind}"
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
            ms_bits = ", ".join(
                f"[{m.id or '?'}] {m.title} ({'done' if m.done else 'open'})" for m in g.milestones[:10]
            )
            ms_part = f" · milestones: {ms_bits}" if ms_bits else ""
            goal_lines.append(
                f"- [{g.id}] {g.title} · {pct}% complete · milestones {done}/{len(g.milestones)}"
                f"{next_part}{target}{ms_part}"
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
                f"- [{h.id}] {h.name} · {'done today' if done_today else 'not done today'} · "
                f"{recent}/7 days · target {h.target_per_week}/week · {h.cadence}"
            )
        parts.append("Habits:\n" + "\n".join(habit_lines))

    if req.pinned_blocks:
        block_lines = []
        for b in req.pinned_blocks[:20]:
            start_iso = ensure_aware(b.start).isoformat()
            end_iso = ensure_aware(b.end).isoformat()
            task_part = f" · taskId {b.task_id}" if b.task_id else ""
            block_lines.append(f"- [{b.id}] {b.title} · {start_iso}–{end_iso}{task_part}")
        parts.append("Pinned focus blocks (protected from auto-scheduling):\n" + "\n".join(block_lines))
    else:
        parts.append("Pinned focus blocks: none.")

    cfg = req.settings if isinstance(req.settings, dict) else {}
    day_start = cfg.get("dayStartHour", req.day_start_hour)
    day_end = cfg.get("dayEndHour", req.day_end_hour)
    max_focus = cfg.get("maxFocusMin", req.max_focus_min)
    brk = cfg.get("breakMin", req.break_min)
    setting_lines = [
        f"- Work hours: {day_start}:00–{day_end}:00",
        f"- Max focus block: {max_focus} min · Break: {brk} min",
    ]
    style = cfg.get("planningStyle")
    if style:
        setting_lines.append(f"- Planning style: {style}")
    cats = cfg.get("categories")
    if isinstance(cats, list) and cats:
        setting_lines.append("- Categories: " + ", ".join(str(c) for c in cats))
    toggle_labels = (
        ("smartReminders", "Smart reminders"),
        ("dailyBriefing", "Daily briefing"),
        ("weeklyReview", "Weekly review"),
        ("deadlineAlerts", "Deadline alerts"),
        ("energyAware", "Energy-aware scheduling"),
        ("autoReschedule", "Auto-reschedule"),
        ("calConnected", "Google Calendar connected"),
        ("tasksConnected", "Google Tasks connected"),
    )
    for key, label in toggle_labels:
        val = cfg.get(key)
        if isinstance(val, bool):
            setting_lines.append(f"- {label}: {'on' if val else 'off'}")
    parts.append("Workspace settings:\n" + "\n".join(setting_lines))

    if req.productivity:
        recent = req.productivity[-7:]
        avg = js_round(sum(d.score for d in recent) / len(recent))
        parts.append(f"Productivity (last {len(recent)} days): average score {js_num(avg)}/100.")

    return "\n\n".join(parts)


@router.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest) -> ChatResponse:
    now = _now(req.now)
    settings = req.settings if isinstance(req.settings, dict) else None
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
        settings=settings,
    )
    gpt, mutations = await llm_reply_with_tools(
        req.message, _context(req, now), history=req.history
    )
    if gpt is not None and gpt.strip():
        reply = gpt
        raw_mutations = mutations
    else:
        reply = result["reply"]
        raw_mutations = result.get("mutations", [])
    valid_mutations: list[Mutation] = []
    for m in raw_mutations:
        try:
            valid_mutations.append(
                m if isinstance(m, Mutation) else Mutation.model_validate(m)
            )
        except Exception:
            continue
    return ChatResponse(
        reply=reply,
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
