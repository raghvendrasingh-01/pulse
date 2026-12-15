"""Pydantic models. Field aliases are camelCase so the payloads match the
Next.js frontend exactly (tasks/events flow through unchanged)."""
from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Priority = Literal["critical", "high", "medium", "low"]
Category = Literal["study", "work", "personal", "health", "interview", "project", "finance", "other"]
Difficulty = Literal["easy", "medium", "hard"]
TaskStatus = Literal["todo", "in_progress", "done", "missed"]


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Subtask(CamelModel):
    id: str
    title: str
    done: bool = False
    estimate_min: int = 30


class Task(CamelModel):
    id: str
    title: str
    description: Optional[str] = None
    category: Category = "other"
    difficulty: Difficulty = "medium"
    estimate_min: int = 60
    deadline: datetime
    status: TaskStatus = "todo"
    progress: float = 0.0
    subtasks: list[Subtask] = Field(default_factory=list)
    importance: Optional[int] = None
    preferred_window: Optional[str] = None
    created_at: Optional[datetime] = None
    # Additional fields persisted by the frontend store.
    manual_priority: Optional[Priority] = None
    attachments: list[str] = Field(default_factory=list)
    deadline_mode: Optional[Literal["date", "period"]] = None
    period_value: Optional[int] = None
    period_unit: Optional[Literal["days", "weeks", "months"]] = None


class CalendarEvent(CamelModel):
    id: str
    title: str
    start: datetime
    end: datetime
    kind: str = "event"
    location: Optional[str] = None


class PriorityFactor(CamelModel):
    label: str
    weight: float
    detail: str


class PriorityResult(CamelModel):
    priority: Priority
    score: float
    reason: str
    factors: list[PriorityFactor]


class RiskResult(CamelModel):
    risk: float
    level: Literal["safe", "watch", "high", "critical"]
    work_remaining_min: float
    free_time_before_deadline_min: float
    message: str
    recommendation: str


class ScheduleBlock(CamelModel):
    id: str
    title: str
    kind: str
    start: datetime
    end: datetime
    task_id: Optional[str] = None
    category: Optional[str] = None
    rescue: bool = False
    pinned: bool = False


class UnplacedBlock(CamelModel):
    task_id: str
    title: str
    minutes: int


# ---- request / response envelopes ----

class ScheduleRequest(CamelModel):
    """Shared scheduling payload. `message` stays optional so `/ai/schedule`
    accepts both the original ChatRequest shape and lean schedule requests."""
    message: Optional[str] = None
    tasks: list[Task] = Field(default_factory=list)
    events: list[CalendarEvent] = Field(default_factory=list)
    now: Optional[datetime] = None
    date: Optional[datetime] = None
    day_start_hour: int = Field(default=8, ge=0, le=23)
    day_end_hour: int = Field(default=22, ge=1, le=24)
    max_focus_min: int = Field(default=90, ge=15, le=480)
    break_min: int = Field(default=15, ge=0, le=180)
    pinned_blocks: list[ScheduleBlock] = Field(default_factory=list)


class ChatTurn(CamelModel):
    role: Literal["user", "assistant"]
    content: str


class ProductivityDay(CamelModel):
    date: str
    completed: int = 0
    focus_hours: float = 0.0
    score: float = 0.0


class UserGoalMilestone(CamelModel):
    id: str = ""
    title: str
    done: bool = False
    eta_weeks: int = 0


class UserGoal(CamelModel):
    id: str = ""
    title: str
    description: str = ""
    target_date: Optional[datetime] = None
    progress: float = 0.0
    milestones: list[UserGoalMilestone] = Field(default_factory=list)
    category: str = "other"


class UserHabit(CamelModel):
    id: str = ""
    name: str
    icon: str = ""
    cadence: str = "daily"
    color: str = "brand"
    completed: list[str] = Field(default_factory=list)
    target_per_week: int = 7


class ChatRequest(ScheduleRequest):
    message: str
    history: list[ChatTurn] = Field(default_factory=list)
    goals: list[UserGoal] = Field(default_factory=list)
    habits: list[UserHabit] = Field(default_factory=list)
    productivity: list[ProductivityDay] = Field(default_factory=list)
    settings: Optional[dict] = None


class ScheduleRangeRequest(ScheduleRequest):
    days: int = Field(default=7, ge=1, le=31)


class ScheduleResponse(CamelModel):
    blocks: list[ScheduleBlock] = Field(default_factory=list)
    unplaced: list[UnplacedBlock] = Field(default_factory=list)


class ScheduleDay(CamelModel):
    date: datetime
    blocks: list[ScheduleBlock] = Field(default_factory=list)


class ScheduleRangeResponse(CamelModel):
    days: list[ScheduleDay] = Field(default_factory=list)
    unplaced: list[UnplacedBlock] = Field(default_factory=list)


MutationType = Literal[
    "create",
    "update",
    "delete",
    "create_event",
    "update_event",
    "delete_event",
    "create_goal",
    "update_goal",
    "delete_goal",
    "toggle_milestone",
    "create_habit",
    "update_habit",
    "delete_habit",
    "set_habit_done",
    "update_settings",
    "pin_block",
    "unpin_block",
    "plan_day",
    "plan_week",
    "sync_integration",
    "navigate",
    "add_subtask",
    "toggle_subtask",
    "breakdown_task",
]


class Mutation(CamelModel):
    """An instruction for the frontend Jarvis controller to apply to its store.

    Task mutations keep the legacy `create`/`update`/`delete` types. Other
    workspace entities use explicit types such as `create_event`,
    `update_goal`, `create_habit`, `update_settings`, `navigate`, etc.
    """
    type: MutationType
    id: Optional[str] = None
    task: Optional[dict] = None
    event: Optional[dict] = None
    goal: Optional[dict] = None
    habit: Optional[dict] = None
    block: Optional[dict] = None
    updates: Optional[dict] = None
    path: Optional[str] = None
    date: Optional[str] = None
    done: Optional[bool] = None
    target: Optional[str] = None
    task_id: Optional[str] = None
    subtask_id: Optional[str] = None
    goal_id: Optional[str] = None
    milestone_id: Optional[str] = None
    title: Optional[str] = None
    estimate_min: Optional[int] = None
    all: Optional[bool] = None


class ChatResponse(CamelModel):
    reply: str
    chips: list[str] = Field(default_factory=list)
    schedule: Optional[list[ScheduleBlock]] = None
    mutations: list[Mutation] = Field(default_factory=list)


class TaskDraft(CamelModel):
    title: str
    description: Optional[str] = None
    category: Category = "study"
    difficulty: Difficulty = "medium"
    estimate_min: int = 60
    deadline: datetime
    importance: Optional[int] = None


class AnalyzeRequest(CamelModel):
    draft: TaskDraft
    events: list[CalendarEvent] = Field(default_factory=list)
    now: Optional[datetime] = None
    day_start_hour: int = Field(default=8, ge=0, le=23)
    day_end_hour: int = Field(default=22, ge=1, le=24)


class AnalyzeResponse(CamelModel):
    priority: PriorityResult
    risk: RiskResult
    adjusted_estimate_min: int
    estimate_delta_pct: float
    subtasks: list[Subtask] = Field(default_factory=list)
    best_slot_label: Optional[str] = None
    best_slot_start: Optional[datetime] = None
    notes: list[str] = Field(default_factory=list)


class GoalPlanRequest(CamelModel):
    title: str = ""
    description: Optional[str] = None
    target_date: Optional[datetime] = None


class GoalMilestone(CamelModel):
    title: str
    eta_weeks: int


class GoalPlanResponse(CamelModel):
    milestones: list[GoalMilestone] = Field(default_factory=list)


class ProductivityScore(CamelModel):
    score: float
    delta: float
    label: str


class OverloadResult(CamelModel):
    overloaded: bool
    committed_hours: float
    meeting_hours: float
    message: str


class AiSuggestion(CamelModel):
    id: str
    kind: str
    title: str
    body: str
    created_at: datetime
    cta: Optional[str] = None


class InsightsRequest(CamelModel):
    tasks: list[Task] = Field(default_factory=list)
    events: list[CalendarEvent] = Field(default_factory=list)
    history: list[ProductivityDay] = Field(default_factory=list)
    now: Optional[datetime] = None


class InsightsResponse(CamelModel):
    productivity: ProductivityScore
    overload: OverloadResult
    briefing: str
    suggestions: list[AiSuggestion] = Field(default_factory=list)
