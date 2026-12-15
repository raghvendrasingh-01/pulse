"""Smoke + parity tests for the FastAPI backend (stdlib unittest / pytest)."""
from __future__ import annotations

import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app import llm as llm_module
from app.main import app
from app.schemas import ChatTurn


NOW = datetime(2026, 7, 7, 8, 0, tzinfo=timezone.utc)  # Tuesday


def task(task_id: str, title: str, deadline: datetime, estimate_min: int, **extra: object) -> dict:
    payload = {
        "id": task_id,
        "title": title,
        "category": "work",
        "difficulty": "medium",
        "estimateMin": estimate_min,
        "deadline": deadline.isoformat(),
        "status": "todo",
        "progress": 0,
        "subtasks": [],
        "createdAt": NOW.isoformat(),
    }
    payload.update(extra)
    return payload


class PulseApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def post(self, path: str, payload: dict):
        res = self.client.post(path, json=payload)
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def test_meta_and_openapi_routes(self) -> None:
        root = self.client.get("/").json()
        self.assertEqual(root["status"], "ok")
        self.assertEqual(self.client.get("/health").json(), {"status": "ok"})

        paths = self.client.get("/openapi.json").json()["paths"]
        for path in (
            "/ai/chat",
            "/ai/analyze",
            "/ai/schedule",
            "/ai/schedule/range",
            "/ai/goal-plan",
            "/ai/insights",
            "/tasks",
            "/schedule-blocks",
            "/ai-suggestions",
            "/chat-messages",
        ):
            self.assertIn(path, paths)

    def test_analyze_returns_best_slot_and_interview_subtasks(self) -> None:
        data = self.post(
            "/ai/analyze",
            {
                "draft": {
                    "title": "Prepare interview",
                    "category": "interview",
                    "difficulty": "hard",
                    "estimateMin": 120,
                    "deadline": (NOW + timedelta(days=2)).isoformat(),
                },
                "events": [],
                "now": NOW.isoformat(),
            },
        )
        self.assertEqual(data["adjustedEstimateMin"], 185)
        self.assertEqual(data["estimateDeltaPct"], 54)
        self.assertEqual(len(data["subtasks"]), 4)
        self.assertEqual(data["subtasks"][0]["title"], "Review the key concepts")
        self.assertEqual(data["bestSlotStart"], "2026-07-07T08:30:00Z")
        self.assertIn("today at", data["bestSlotLabel"])
        self.assertTrue(any(note.startswith("Best time to start:") for note in data["notes"]))

    def test_goal_plan_templates(self) -> None:
        cases = {
            "Land a Google internship": "Finish DSA patterns (arrays → graphs)",
            "Get fit and run a marathon": "Set baseline & training plan",
            "Launch my SaaS startup": "Validate the problem",
            "Learn Japanese guitar": "Learn the fundamentals",
            "Crack the GRE exam": "Diagnose weak areas",
            "Read more books": "Break the goal into phases",
        }
        for title, first_milestone in cases.items():
            data = self.post("/ai/goal-plan", {"title": title})
            self.assertEqual(data["milestones"][0]["title"], first_milestone, title)
            self.assertTrue(all("etaWeeks" in m for m in data["milestones"]))

    def test_schedule_defers_early_tasks_and_flags_unplaced(self) -> None:
        upcoming = task("early", "Early task", NOW + timedelta(days=5), 60)
        due_soon = task("soon", "Due soon", NOW + timedelta(hours=2), 30)
        data = self.post(
            "/ai/schedule",
            {"tasks": [upcoming, due_soon], "events": [], "now": NOW.isoformat()},
        )
        focus = [b for b in data["blocks"] if b["kind"] == "focus"]
        self.assertEqual([b["taskId"] for b in focus], ["soon"])
        self.assertEqual(focus[0]["start"], "2026-07-07T08:00:00Z")
        self.assertEqual(focus[0]["end"], "2026-07-07T08:30:00Z")
        self.assertEqual(data["unplaced"], [{"taskId": "early", "title": "Early task", "minutes": 60}])

    def test_schedule_respects_events_and_pinned_blocks(self) -> None:
        due_soon = task("soon", "Due soon", NOW + timedelta(hours=2), 30)
        pinned = {
            "id": "pin-1",
            "title": "Due soon",
            "kind": "focus",
            "start": "2026-07-07T09:00:00Z",
            "end": "2026-07-07T09:30:00Z",
            "taskId": "soon",
        }
        data = self.post(
            "/ai/schedule",
            {
                "tasks": [due_soon],
                "events": [
                    {
                        "id": "evt-1",
                        "title": "Standup",
                        "start": "2026-07-07T08:00:00Z",
                        "end": "2026-07-07T08:30:00Z",
                        "kind": "meeting",
                    }
                ],
                "now": NOW.isoformat(),
                "pinnedBlocks": [pinned],
            },
        )
        blocks = data["blocks"]
        self.assertEqual(len(blocks), 2)
        self.assertEqual([b["kind"] for b in blocks], ["event", "focus"])
        self.assertEqual(blocks[1]["id"], "pin-1")
        self.assertTrue(blocks[1]["pinned"])
        self.assertEqual(blocks[1]["start"], "2026-07-07T09:00:00Z")
        self.assertEqual(data["unplaced"], [])

    def test_schedule_skips_tiny_leftover_and_fills_gap_with_next_task(self) -> None:
        first = task("first", "Almost done", NOW + timedelta(hours=1), 60)
        first["progress"] = 0.4  # 36 min remaining -> 6 min leftover after first gap
        second = task("second", "Next task", NOW + timedelta(hours=6), 60)
        data = self.post(
            "/ai/schedule",
            {
                "tasks": [first, second],
                "events": [
                    {
                        "id": "evt-1",
                        "title": "Standup",
                        "start": (NOW + timedelta(minutes=30)).isoformat(),
                        "end": (NOW + timedelta(minutes=45)).isoformat(),
                        "kind": "meeting",
                    }
                ],
                "now": NOW.isoformat(),
                "dayStartHour": 8,
                "dayEndHour": 10,
                "maxFocusMin": 45,
                "breakMin": 0,
            },
        )
        focus = [b for b in data["blocks"] if b["kind"] == "focus"]
        first_blocks = [b for b in focus if b["taskId"] == "first"]
        self.assertEqual(len(first_blocks), 1)
        self.assertEqual(first_blocks[0]["start"], "2026-07-07T08:00:00Z")
        self.assertEqual(first_blocks[0]["end"], "2026-07-07T08:30:00Z")
        # The 6-minute leftover is skipped so the second task can use the post-event gap.
        after_event = [b for b in focus if b["taskId"] == "second"]
        self.assertTrue(after_event)
        self.assertEqual(after_event[0]["start"], "2026-07-07T08:45:00Z")

    def test_schedule_range_carries_work_across_days(self) -> None:
        work = task("work", "Big project", datetime(2026, 7, 8, 18, 0, tzinfo=timezone.utc), 240)
        data = self.post(
            "/ai/schedule/range",
            {
                "tasks": [work],
                "events": [],
                "now": NOW.isoformat(),
                "days": 2,
                "dayStartHour": 8,
                "dayEndHour": 11,
            },
        )
        self.assertEqual(len(data["days"]), 2)

        def focus_minutes(blocks: list[dict]) -> float:
            return sum(
                (datetime.fromisoformat(b["end"]) - datetime.fromisoformat(b["start"])).total_seconds() / 60
                for b in blocks
                if b["kind"] == "focus"
            )

        self.assertEqual(focus_minutes(data["days"][0]["blocks"]), 180)
        self.assertEqual(focus_minutes(data["days"][1]["blocks"]), 60)
        self.assertEqual(data["unplaced"], [])

    def test_chat_plan_week_returns_schedule(self) -> None:
        t = task("t1", "Prepare interview", NOW + timedelta(hours=2), 30, category="interview")
        data = self.post(
            "/ai/chat",
            {"message": "Plan my week", "tasks": [t], "events": [], "now": NOW.isoformat()},
        )
        self.assertIn("plan for your week", data["reply"])
        self.assertIn("Today", data["reply"])
        self.assertTrue(data["schedule"])
        self.assertEqual(data["chips"], ["Regenerate", "Show risks", "Add a task"])
        self.assertEqual(data["mutations"], [])

    def _workspace_payload(self) -> dict:
        return {
            "tasks": [
                task(
                    "t1",
                    "Prepare interview",
                    NOW + timedelta(hours=5),
                    60,
                    category="interview",
                    progress=0.4,
                    subtasks=[
                        {"id": "s1", "title": "Review system design", "done": False, "estimateMin": 30}
                    ],
                ),
                task(
                    "t2",
                    "Q4 Architecture RFC",
                    NOW - timedelta(hours=2),
                    60,
                    category="project",
                    status="in_progress",
                ),
                task(
                    "t3",
                    "Gym session",
                    NOW + timedelta(days=2),
                    60,
                    category="health",
                    status="done",
                    progress=1,
                ),
            ],
            "events": [
                {
                    "id": "e1",
                    "title": "Standup",
                    "start": (NOW + timedelta(minutes=30)).isoformat(),
                    "end": (NOW + timedelta(minutes=60)).isoformat(),
                    "kind": "meeting",
                }
            ],
            "now": NOW.isoformat(),
            "goals": [
                {
                    "id": "g1",
                    "title": "Launch product",
                    "description": "Ship v1",
                    "targetDate": (NOW + timedelta(days=45)).isoformat(),
                    "progress": 0.4,
                    "category": "project",
                    "milestones": [
                        {"id": "m1", "title": "Beta", "done": True, "etaWeeks": 1},
                        {"id": "m2", "title": "GA", "done": False, "etaWeeks": 3},
                    ],
                }
            ],
            "habits": [
                {
                    "id": "h1",
                    "name": "Deep Focus",
                    "icon": "Code2",
                    "cadence": "daily",
                    "color": "brand",
                    "targetPerWeek": 7,
                    "completed": [NOW.date().isoformat(), (NOW - timedelta(days=1)).date().isoformat()],
                }
            ],
            "productivity": [
                {
                    "date": (NOW - timedelta(days=i)).date().isoformat(),
                    "completed": 2,
                    "focusHours": 4.5,
                    "score": 75 + i,
                }
                for i in range(7)
            ],
        }

    def test_chat_answers_arbitrary_workspace_questions(self) -> None:
        base = self._workspace_payload()

        due = self.post("/ai/chat", {**base, "message": "What's due today?"})
        self.assertIn("Prepare interview", due["reply"])
        self.assertIn("Q4 Architecture RFC", due["reply"])

        interview = self.post("/ai/chat", {**base, "message": "When is my interview?"})
        self.assertIn("Prepare interview", interview["reply"])
        self.assertIn("interview", interview["reply"])

        calendar = self.post("/ai/chat", {**base, "message": "What's on my calendar today?"})
        self.assertIn("Standup", calendar["reply"])

        goals = self.post("/ai/chat", {**base, "message": "What are my goals?"})
        self.assertIn("Launch product", goals["reply"])
        self.assertIn("40%", goals["reply"])

        habits = self.post("/ai/chat", {**base, "message": "How are my habits?"})
        self.assertIn("Deep Focus", habits["reply"])
        self.assertIn("2-day streak", habits["reply"])

        summary = self.post("/ai/chat", {**base, "message": "Summarize my priorities"})
        self.assertIn("Productivity score", summary["reply"])

        count = self.post("/ai/chat", {**base, "message": "How many tasks are open?"})
        self.assertIn("2 open tasks", count["reply"])

        math = self.post("/ai/chat", {**base, "message": "What is 12 * 12?"})
        self.assertIn("144", math["reply"])

        followup = self.post(
            "/ai/chat",
            {
                **base,
                "message": "When is it due?",
                "history": [
                    {"role": "user", "content": "What's due today?"},
                    {"role": "assistant", "content": "**Prepare interview** is the next one."},
                ],
            },
        )
        self.assertIn("Prepare interview", followup["reply"])
        self.assertIn("due", followup["reply"].lower())

        subtasks = self.post(
            "/ai/chat",
            {
                **base,
                "message": "Show my subtasks",
                "history": [
                    {"role": "assistant", "content": "**Prepare interview** is the next one."},
                ],
            },
        )
        self.assertIn("Review system design", subtasks["reply"])

        offline = self.post("/ai/chat", {**base, "message": "What is the capital of France?"})
        self.assertIn("offline mode", offline["reply"])
        self.assertIsNone(offline.get("schedule"))
        self.assertEqual(offline["mutations"], [])

        weather = self.post("/ai/chat", {**base, "message": "What's the weather today?"})
        self.assertIn("offline mode", weather["reply"])
        self.assertNotIn("Prepare interview", weather["reply"])

    def test_chat_route_uses_llm_freeform_answer_and_forwards_history(self) -> None:
        mock_llm = AsyncMock(return_value=("Paris is the capital of France.", []))
        history = [
            {"role": "user", "content": "I am planning a trip."},
            {"role": "assistant", "content": "Where are you thinking of going?"},
        ]
        with patch("app.routers.ai.llm_reply_with_tools", mock_llm):
            data = self.post(
                "/ai/chat",
                {
                    "message": "What is the capital of France?",
                    "tasks": [],
                    "events": [],
                    "now": NOW.isoformat(),
                    "history": history,
                },
            )
        self.assertEqual(data["reply"], "Paris is the capital of France.")
        self.assertEqual(data["mutations"], [])
        mock_llm.assert_awaited_once()
        args, kwargs = mock_llm.await_args
        self.assertEqual(args[0], "What is the capital of France?")
        self.assertTrue(args[1].startswith("The current date and time is"))
        self.assertEqual([turn.content for turn in kwargs["history"]], [h["content"] for h in history])

    def test_llm_adapter_passes_history_and_system_prompt(self) -> None:
        captured: dict[str, object] = {}

        async def fake_run(client, model, messages, headers, timeout):
            captured["messages"] = messages
            return "Quantum mechanics describes matter at small scales.", []

        async def scenario():
            with (
                patch.object(llm_module, "get_settings", return_value=SimpleNamespace(has_llm=True)),
                patch.object(
                    llm_module,
                    "_client_and_models",
                    return_value=(object(), ["test-model"], {}, 5.0),
                ),
                patch.object(llm_module, "_run_model", side_effect=fake_run),
            ):
                return await llm_module.llm_reply_with_tools(
                    "Explain quantum mechanics",
                    "Workspace snapshot",
                    history=[
                        ChatTurn(role="user", content="Hi"),
                        ChatTurn(role="assistant", content="Hello"),
                    ],
                )

        reply, mutations = asyncio.run(scenario())
        self.assertEqual(reply, "Quantum mechanics describes matter at small scales.")
        self.assertEqual(mutations, [])
        messages = captured["messages"]
        self.assertEqual([m["role"] for m in messages], ["system", "user", "assistant", "user"])
        self.assertIn("Answer ANY question", messages[0]["content"])
        self.assertIn("Workspace context:\nWorkspace snapshot", messages[0]["content"])
        self.assertEqual(messages[1]["content"], "Hi")
        self.assertEqual(messages[2]["content"], "Hello")
        self.assertEqual(messages[3]["content"], "Explain quantum mechanics")

    def _chat_workspace(self, message: str, **extra: object) -> dict:
        return self.post("/ai/chat", {**self._workspace_payload(), "message": message, **extra})

    def _one_mutation(self, message: str, **extra: object) -> dict:
        data = self._chat_workspace(message, **extra)
        self.assertEqual(len(data["mutations"]), 1, data)
        return data["mutations"][0]

    def test_jarvis_offline_actions_cover_the_whole_workspace(self) -> None:
        # Tasks: create, status, reschedule, detail edits, delete.
        create = self._one_mutation("Add a task to prep my interview tomorrow at 5pm")
        self.assertEqual(create["type"], "create")
        self.assertEqual(create["task"]["title"], "Prep my interview")
        self.assertEqual(create["task"]["category"], "interview")
        self.assertTrue(create["task"]["deadline"].startswith("2026-07-08T17:00:00"))

        done = self._one_mutation("Mark Prepare interview done")
        self.assertEqual(done["type"], "update")
        self.assertEqual(done["id"], "t1")
        self.assertEqual(done["updates"], {"status": "done", "progress": 1})

        rescheduled = self._one_mutation("Reschedule Prepare interview to Friday at 3pm")
        self.assertEqual(rescheduled["id"], "t1")
        self.assertTrue(rescheduled["updates"]["deadline"].startswith("2026-07-10T15:00:00"))

        deleted = self._one_mutation("Delete task Q4 Architecture RFC")
        self.assertEqual(deleted, {**deleted, "type": "delete", "id": "t2"})

        renamed = self._one_mutation("Rename Prepare interview to Prepare final interview")
        self.assertEqual(renamed["updates"]["title"], "Prepare final interview")
        priority = self._one_mutation("Set priority of Prepare interview to high")
        self.assertEqual(priority["updates"]["manualPriority"], "high")
        category = self._one_mutation("Move Prepare interview to study category")
        self.assertEqual(category["updates"]["category"], "study")
        estimate = self._one_mutation("Set estimate of Prepare interview to 2 hours")
        self.assertEqual(estimate["updates"]["estimateMin"], 120)
        progress = self._one_mutation("Set progress of Prepare interview to 50%")
        self.assertEqual(progress["updates"]["progress"], 0.5)
        started = self._one_mutation("Start Prepare interview")
        self.assertEqual(started["updates"], {"status": "in_progress"})
        reopened = self._one_mutation("Reopen Prepare interview")
        self.assertEqual(reopened["updates"], {"status": "todo", "progress": 0})

        # Subtasks: add, toggle with explicit desired state, break down.
        sub_add = self._one_mutation("Add a subtask Read chapter 1 to Prepare interview")
        self.assertEqual(sub_add["type"], "add_subtask")
        self.assertEqual(sub_add["taskId"], "t1")
        self.assertEqual(sub_add["title"], "Read chapter 1")
        sub_done = self._one_mutation("Mark subtask Review system design done")
        self.assertEqual(sub_done["type"], "toggle_subtask")
        self.assertEqual(sub_done["taskId"], "t1")
        self.assertEqual(sub_done["subtaskId"], "s1")
        self.assertIs(sub_done["done"], True)
        breakdown = self._one_mutation("Break down Prepare interview")
        self.assertEqual(breakdown["type"], "breakdown_task")
        self.assertEqual(breakdown["taskId"], "t1")

        # Calendar events: create, move, delete.
        event = self._one_mutation("Add a meeting with Sam tomorrow at 3pm")
        self.assertEqual(event["type"], "create_event")
        self.assertEqual(event["event"]["title"], "Meeting with Sam")
        self.assertEqual(event["event"]["kind"], "meeting")
        self.assertTrue(event["event"]["start"].startswith("2026-07-08T15:00:00"))
        personal = self._one_mutation("Add an event called Dentist appointment next Monday at 10am")
        self.assertEqual(personal["event"]["kind"], "personal")
        moved = self._one_mutation("Move Standup to 9:30am")
        self.assertEqual(moved["type"], "update_event")
        self.assertEqual(moved["id"], "e1")
        self.assertTrue(moved["updates"]["start"].startswith("2026-07-07T09:30:00"))
        self.assertTrue(moved["updates"]["end"].startswith("2026-07-07T10:00:00"))
        removed_event = self._one_mutation("Delete event Standup")
        self.assertEqual(removed_event["type"], "delete_event")
        self.assertEqual(removed_event["id"], "e1")

        # Goals: create with milestones, progress, milestone toggle, rename, target, complete, delete.
        goal = self._one_mutation("Create a goal to learn TypeScript by October")
        self.assertEqual(goal["type"], "create_goal")
        self.assertEqual(goal["goal"]["title"], "Learn TypeScript")
        self.assertEqual(len(goal["goal"]["milestones"]), 4)
        self.assertTrue(goal["goal"]["targetDate"].startswith("2026-10-31"))
        goal_progress = self._one_mutation("Set goal Launch product progress to 80%")
        self.assertEqual(goal_progress["type"], "update_goal")
        self.assertEqual(goal_progress["id"], "g1")
        self.assertEqual(goal_progress["updates"], {"progress": 0.8})
        milestone = self._one_mutation("Complete milestone GA in Launch product")
        self.assertEqual(milestone["type"], "toggle_milestone")
        self.assertEqual(milestone["goalId"], "g1")
        self.assertEqual(milestone["milestoneId"], "m2")
        goal_complete = self._one_mutation("Mark goal Launch product complete")
        self.assertEqual(goal_complete["updates"]["progress"], 1)
        self.assertTrue(all(m["done"] for m in goal_complete["updates"]["milestones"]))
        goal_rename = self._one_mutation("Rename goal Launch product to Launch v2")
        self.assertEqual(goal_rename["updates"]["title"], "Launch v2")
        goal_move = self._one_mutation("Reschedule goal Launch product to December")
        self.assertTrue(goal_move["updates"]["targetDate"].startswith("2026-12-31"))
        goal_delete = self._one_mutation("Delete goal Launch product")
        self.assertEqual(goal_delete["type"], "delete_goal")
        self.assertEqual(goal_delete["id"], "g1")

        # Habits: create, frequency changes, done/undo, rename, delete.
        habit = self._one_mutation("Start a daily habit to read")
        self.assertEqual(habit["type"], "create_habit")
        self.assertEqual(habit["habit"]["name"], "Read")
        self.assertEqual(habit["habit"]["cadence"], "daily")
        self.assertEqual(habit["habit"]["targetPerWeek"], 7)
        self.assertEqual(habit["habit"]["icon"], "BookOpen")
        habit_freq = self._one_mutation("Change Deep Focus to 3 times a week")
        self.assertEqual(habit_freq["type"], "update_habit")
        self.assertEqual(habit_freq["id"], "h1")
        self.assertEqual(habit_freq["updates"], {"cadence": "weekly", "targetPerWeek": 3})
        habit_daily = self._one_mutation("Set Deep Focus habit to daily")
        self.assertEqual(habit_daily["updates"], {"cadence": "daily", "targetPerWeek": 7})
        habit_done = self._one_mutation("Unmark Deep Focus for yesterday")
        self.assertEqual(habit_done["type"], "set_habit_done")
        self.assertEqual(habit_done["id"], "h1")
        self.assertEqual(habit_done["date"], "2026-07-06")
        self.assertIs(habit_done["done"], False)
        habit_rename = self._one_mutation("Rename habit Deep Focus to Focus")
        self.assertEqual(habit_rename["updates"]["name"], "Focus")
        habit_delete = self._one_mutation("Delete habit Deep Focus")
        self.assertEqual(habit_delete["type"], "delete_habit")
        self.assertEqual(habit_delete["id"], "h1")

        # Settings: work hours, focus/break lengths, style, toggles.
        hours = self._one_mutation("Set my work hours to 9am to 6pm")
        self.assertEqual(hours["type"], "update_settings")
        self.assertEqual(hours["updates"], {"dayStartHour": 9, "dayEndHour": 18})
        focus = self._one_mutation("Set max focus to 45 minutes")
        self.assertEqual(focus["updates"], {"maxFocusMin": 45})
        brk = self._one_mutation("Set break length to 10 minutes")
        self.assertEqual(brk["updates"], {"breakMin": 10})
        style = self._one_mutation("Make my planning style aggressive")
        self.assertEqual(style["updates"], {"planningStyle": "aggressive"})
        toggle = self._one_mutation("Turn off smart reminders")
        self.assertEqual(toggle["updates"], {"smartReminders": False})

        # Pinned blocks, navigation, integrations.
        pin = self._one_mutation("Pin Deep work block tomorrow from 3pm to 5pm")
        self.assertEqual(pin["type"], "pin_block")
        self.assertEqual(pin["block"]["title"], "Deep work block")
        self.assertTrue(pin["block"]["start"].startswith("2026-07-08T15:00:00"))
        self.assertTrue(pin["block"]["end"].startswith("2026-07-08T17:00:00"))
        self.assertTrue(pin["block"]["pinned"])
        unpin_all = self._one_mutation("Unpin all pinned blocks")
        self.assertEqual(unpin_all["type"], "unpin_block")
        self.assertIs(unpin_all["all"], True)
        pinned_payload = [
            {
                "id": "pin1",
                "title": "Deep work block",
                "kind": "focus",
                "start": "2026-07-07T10:00:00Z",
                "end": "2026-07-07T11:00:00Z",
                "pinned": True,
            }
        ]
        unpin = self._one_mutation("Unpin Deep work block", pinnedBlocks=pinned_payload)
        self.assertEqual(unpin["type"], "unpin_block")
        self.assertEqual(unpin["id"], "pin1")
        navigate = self._one_mutation("Open my calendar")
        self.assertEqual(navigate["type"], "navigate")
        self.assertEqual(navigate["path"], "/calendar")
        sync = self._one_mutation("Sync my calendar")
        self.assertEqual(sync["type"], "sync_integration")
        self.assertEqual(sync["target"], "calendar")

    def test_jarvis_planning_uses_settings_and_pinned_blocks(self) -> None:
        data = self._chat_workspace(
            "Plan my day",
            settings={
                "dayStartHour": 9,
                "dayEndHour": 12,
                "maxFocusMin": 45,
                "breakMin": 0,
            },
            pinnedBlocks=[
                {
                    "id": "pin1",
                    "title": "Deep focus",
                    "kind": "focus",
                    "start": "2026-07-07T10:00:00Z",
                    "end": "2026-07-07T10:45:00Z",
                    "pinned": True,
                }
            ],
        )
        self.assertEqual(data["mutations"], [])
        self.assertTrue(data["schedule"])
        pinned = [b for b in data["schedule"] if b["id"] == "pin1"]
        self.assertEqual(len(pinned), 1)
        self.assertTrue(pinned[0]["pinned"])
        focus_blocks = [b for b in data["schedule"] if b["kind"] == "focus" and b["id"] != "pin1"]
        self.assertTrue(focus_blocks)
        self.assertTrue(all(b["start"] >= "2026-07-07T09:00:00Z" for b in focus_blocks))
        self.assertTrue(all(b["end"] <= "2026-07-07T12:00:00Z" for b in focus_blocks))
        durations = [
            (datetime.fromisoformat(b["end"]) - datetime.fromisoformat(b["start"])).total_seconds() / 60
            for b in focus_blocks
        ]
        self.assertLessEqual(max(durations), 45)

    def test_jarvis_llm_tools_prompt_and_mutation_mapping(self) -> None:
        expected_tools = {
            "create_task",
            "update_task",
            "delete_task",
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
            "add_subtask",
            "toggle_subtask",
            "update_settings",
            "navigate",
            "pin_block",
            "unpin_block",
            "plan_day",
            "plan_week",
            "sync_integration",
        }
        tool_names = {tool["function"]["name"] for tool in llm_module.TOOLS}
        self.assertEqual(tool_names, expected_tools)
        self.assertIn("Pulse Jarvis", llm_module.SYSTEM_PROMPT)
        self.assertIn("operate the entire app through tools", llm_module.SYSTEM_PROMPT)
        self.assertIn("Answer ANY question", llm_module.SYSTEM_PROMPT)

        map_tool = llm_module._tool_call_to_mutation
        self.assertEqual(
            map_tool("toggle_subtask", {"taskId": "t1", "subtaskId": "s1", "done": True}),
            {"type": "toggle_subtask", "taskId": "t1", "subtaskId": "s1", "done": True},
        )
        self.assertEqual(
            map_tool("toggle_subtask", {"taskId": "t1", "subtaskId": "s1"}),
            {"type": "toggle_subtask", "taskId": "t1", "subtaskId": "s1"},
        )
        self.assertEqual(
            map_tool("set_habit_done", {"id": "h1", "done": False, "date": "2026-07-06"}),
            {"type": "set_habit_done", "id": "h1", "done": False, "date": "2026-07-06"},
        )
        self.assertEqual(
            map_tool("update_settings", {"planningStyle": "relaxed", "autoReschedule": True}),
            {"type": "update_settings", "updates": {"planningStyle": "relaxed", "autoReschedule": True}},
        )
        self.assertEqual(
            map_tool("navigate", {"path": "/planner"}),
            {"type": "navigate", "path": "/planner"},
        )
        self.assertIsNone(map_tool("navigate", {"path": "https://evil.example"}))
        self.assertEqual(
            map_tool("pin_block", {"start": "2026-07-08T15:00:00Z", "end": "2026-07-08T17:00:00Z"}),
            {
                "type": "pin_block",
                "block": {
                    "title": "Focus block",
                    "kind": "focus",
                    "start": "2026-07-08T15:00:00Z",
                    "end": "2026-07-08T17:00:00Z",
                    "pinned": True,
                },
            },
        )
        self.assertEqual(map_tool("unpin_block", {"all": True}), {"type": "unpin_block", "all": True})
        self.assertEqual(map_tool("plan_week", {}), {"type": "plan_week"})
        self.assertEqual(
            map_tool("sync_integration", {"target": "tasks"}),
            {"type": "sync_integration", "target": "tasks"},
        )

    def test_jarvis_llm_loop_executes_multiple_tool_rounds(self) -> None:
        calls: list[dict] = []

        class FakeCompletions:
            async def create(self, **kwargs):
                calls.append(kwargs)
                if len(calls) == 1:
                    message = SimpleNamespace(
                        content=None,
                        tool_calls=[
                            SimpleNamespace(
                                id="call_1",
                                type="function",
                                function=SimpleNamespace(
                                    name="create_task",
                                    arguments='{"title":"Prep interview","deadline":"2026-07-08T17:00:00Z","category":"interview"}',
                                ),
                            ),
                            SimpleNamespace(
                                id="call_2",
                                type="function",
                                function=SimpleNamespace(
                                    name="update_settings",
                                    arguments='{"dayStartHour":9,"dayEndHour":18}',
                                ),
                            ),
                        ],
                    )
                    message.model_dump = lambda **_: {
                        "role": "assistant",
                        "content": None,
                        "tool_calls": [
                            {"id": "call_1", "type": "function"},
                            {"id": "call_2", "type": "function"},
                        ],
                    }
                    return SimpleNamespace(choices=[SimpleNamespace(message=message)])
                return SimpleNamespace(
                    choices=[
                        SimpleNamespace(
                            message=SimpleNamespace(
                                content="Created **Prep interview** and updated work hours.",
                                tool_calls=[],
                            )
                        )
                    ]
                )

        client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
        text, mutations = asyncio.run(
            llm_module._run_model(
                client,
                "test-model",
                [{"role": "user", "content": "Add prep interview and set work hours 9 to 6"}],
                {},
                5.0,
            )
        )
        self.assertEqual(text, "Created **Prep interview** and updated work hours.")
        self.assertEqual([m["type"] for m in mutations], ["create", "update_settings"])
        self.assertEqual(mutations[0]["task"]["title"], "Prep interview")
        self.assertEqual(mutations[1]["updates"], {"dayStartHour": 9, "dayEndHour": 18})
        self.assertEqual(len(calls), 2)
        self.assertEqual(len(calls[1]["tools"]), len(llm_module.TOOLS))
        tool_messages = [m for m in calls[1]["messages"] if m["role"] == "tool"]
        self.assertEqual([m["tool_call_id"] for m in tool_messages], ["call_1", "call_2"])

    def test_jarvis_llm_loop_keeps_tool_mutations_when_followup_fails(self) -> None:
        class FakeCompletions:
            def __init__(self):
                self.calls = 0

            async def create(self, **kwargs):
                self.calls += 1
                if self.calls > 1:
                    raise RuntimeError("follow-up round failed")
                message = SimpleNamespace(
                    content=None,
                    tool_calls=[
                        SimpleNamespace(
                            id="call_1",
                            type="function",
                            function=SimpleNamespace(
                                name="delete_task",
                                arguments='{"id":"t1"}',
                            ),
                        )
                    ],
                )
                message.model_dump = lambda **_: {
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [{"id": "call_1", "type": "function"}],
                }
                return SimpleNamespace(choices=[SimpleNamespace(message=message)])

        completions = FakeCompletions()
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
        text, mutations = asyncio.run(
            llm_module._run_model(
                client,
                "test-model",
                [{"role": "user", "content": "Delete task t1"}],
                {},
                5.0,
            )
        )
        self.assertEqual(completions.calls, 2)
        self.assertEqual(mutations, [{"type": "delete", "id": "t1"}])
        self.assertTrue(text and "applied" in text.lower())

    def test_jarvis_chat_route_enriches_context_and_returns_llm_mutations(self) -> None:
        captured: dict[str, str] = {}

        async def fake_llm(message: str, context: str, history=None):
            captured["message"] = message
            captured["context"] = context
            return (
                "Opened your planner and updated settings.",
                [
                    {"type": "navigate", "path": "/planner"},
                    {"type": "update_settings", "updates": {"planningStyle": "relaxed"}},
                    {"type": "not_a_real_mutation"},
                ],
            )

        with patch("app.routers.ai.llm_reply_with_tools", AsyncMock(side_effect=fake_llm)):
            data = self.post(
                "/ai/chat",
                {
                    **self._workspace_payload(),
                    "message": "Open my planner and make planning relaxed",
                    "settings": {
                        "dayStartHour": 9,
                        "dayEndHour": 18,
                        "maxFocusMin": 45,
                        "breakMin": 10,
                        "planningStyle": "relaxed",
                        "autoReschedule": True,
                        "calConnected": True,
                        "tasksConnected": False,
                    },
                    "pinnedBlocks": [
                        {
                            "id": "pin1",
                            "title": "Deep work",
                            "kind": "focus",
                            "start": "2026-07-07T10:00:00Z",
                            "end": "2026-07-07T11:00:00Z",
                            "pinned": True,
                        }
                    ],
                },
            )
        self.assertEqual(data["reply"], "Opened your planner and updated settings.")
        self.assertEqual([m["type"] for m in data["mutations"]], ["navigate", "update_settings"])
        self.assertEqual(data["mutations"][0]["path"], "/planner")
        self.assertEqual(data["mutations"][1]["updates"], {"planningStyle": "relaxed"})
        context = captured["context"]
        for snippet in (
            "[t1] Prepare interview",
            "[s1] Review system design",
            "[e1] Standup",
            "[g1] Launch product",
            "[m1] Beta",
            "[h1] Deep Focus",
            "[pin1] Deep work",
            "Work hours: 9:00–18:00",
            "Max focus block: 45 min · Break: 10 min",
            "Planning style: relaxed",
            "Auto-reschedule: on",
            "Google Calendar connected: on",
            "Google Tasks connected: off",
        ):
            self.assertIn(snippet, context)

    def test_insights_detects_overload_and_risk(self) -> None:
        t = task("t1", "Ship release", NOW + timedelta(hours=10), 300, category="project", difficulty="hard")
        data = self.post(
            "/ai/insights",
            {
                "tasks": [t],
                "events": [
                    {
                        "id": "e1",
                        "title": "All-day planning",
                        "start": "2026-07-07T09:00:00Z",
                        "end": "2026-07-07T15:00:00Z",
                        "kind": "meeting",
                    }
                ],
                "history": [],
                "now": NOW.isoformat(),
            },
        )
        self.assertTrue(data["overload"]["overloaded"])
        self.assertEqual(data["overload"]["meetingHours"], 6.0)
        self.assertEqual(data["overload"]["committedHours"], 11.0)
        self.assertIn("biggest risk", data["briefing"])
        kinds = [s["kind"] for s in data["suggestions"]]
        self.assertIn("burnout", kinds)
        self.assertIn("risk", kinds)
        self.assertIn("focus", kinds)


if __name__ == "__main__":
    unittest.main()
