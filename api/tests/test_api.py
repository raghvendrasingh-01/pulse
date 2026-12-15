"""Smoke + parity tests for the FastAPI backend (stdlib unittest / pytest)."""
from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app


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
