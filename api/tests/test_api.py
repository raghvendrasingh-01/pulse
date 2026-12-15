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
