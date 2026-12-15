# Pulse API

FastAPI backend for Pulse — the AI Chief of Staff.

## What's inside

| Path | Purpose |
|------|---------|
| `app/main.py` | App entrypoint, CORS, router wiring |
| `app/config.py` | Env-driven settings |
| `app/schemas.py` | Pydantic models (camelCase — identical to the frontend payloads) |
| `app/intelligence/` | The AI engine: `priority`, `risk`, `scheduler`, `planner`, `actions`, `breakdown`, `insights` |
| `app/llm.py` | Optional OpenAI/OpenRouter Jarvis adapter (answers free-form questions and executes full-workspace tool calls over multiple rounds when a key is set) |
| `app/supabase.py` | Async PostgREST client (service-role) |
| `app/routers/` | `health`, `ai` (stateless), `storage`, and generated CRUD resources |

The **AI routes are stateless** — tasks and events arrive in the request body,
so they work with or without a database. The engine is in parity with the
frontend TypeScript implementation:

- **Priority & risk** — workload-aware scores, deadline-risk from real free
  calendar time, and JavaScript-compatible rounding for identical numbers.
- **Smart scheduler** — multi-day work depletion, deadline-day deferral for
  non-urgent tasks, pinned blocks, and configurable day/focus/break settings.
- **Jarvis chat control** — the AI chat is a full workspace controller. It
  answers arbitrary questions and returns typed `Mutation`s the frontend applies
  directly to its store for tasks/subtasks, calendar events, goals and
  milestones, habits, settings, pinned focus blocks, integrations, navigation,
  and day/week planning. With an LLM key, the model calls the 23-tool surface in
  `app/llm.py` (multi-round tool loop); without a key, the deterministic
  `app/intelligence/actions.py` parser mirrors the same commands offline.
- **Planner & task analysis** — conversational chat that answers arbitrary
  questions (workspace lookups, deadlines, calendar, goals, habits, summaries,
  arithmetic, or general Q&A via an LLM), produces schedules/mutations for
  planning requests, estimate correction, subtask templates, best-slot
  suggestions, and milestone templates (internship, fitness, launch, learning,
  exams). Planning respects workspace `settings` (work hours, max focus, break
  length) and `pinnedBlocks`.
- **Insights** — productivity score, overload/burnout detection, daily
  briefing, and the proactive suggestion feed.

### AI endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/ai/chat` | Jarvis chat reply (history + enriched workspace context with entity IDs, settings, and pinned blocks), chips, optional schedule, and full-workspace mutations |
| `POST` | `/ai/analyze` | Task draft analysis: priority, risk, subtasks, best slot, notes |
| `POST` | `/ai/schedule` | Single-day schedule with pinned blocks and settings |
| `POST` | `/ai/schedule/range` | Multi-day schedule carrying remaining work forward |
| `POST` | `/ai/goal-plan` | Milestone roadmap for a goal title |
| `POST` | `/ai/insights` | Productivity score, overload, briefing, suggestions |

### Persistence endpoints

Supabase-backed CRUD is exposed at `/tasks`, `/habits`, `/goals`, `/events`,
`/schedule-blocks`, `/notifications`, `/ai-suggestions`, and `/chat-messages`.
All queries are scoped to the authenticated user (Clerk JWT or dev
`X-User-Id`). Uploads go through `POST /storage/task-attachments`.

## Run locally

```bash
cd pulse/api
uv venv --python 3.12
uv pip install -e .
cp .env.example .env         # fill in Supabase creds (optional for AI routes)
uv run uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/docs for the interactive API.

## Tests

```bash
cd pulse/api
python -m unittest discover -s tests -v
```

The test suite exercises the AI endpoints, scheduler deferral/pinned/range
behavior, goal templates, insights, offline Jarvis actions across every
workspace entity, settings-aware planning, and mocked multi-round LLM tool
calling without requiring Supabase or an LLM key.

### Jarvis commands

From the chat view, command bar, or planner you can ask questions or control
Pulse directly. Examples:

- **Tasks & subtasks:** "Add a task to prep my interview tomorrow at 5pm",
  "Mark Prepare interview done", "Reschedule Prepare interview to Friday at
  3pm", "Add a subtask Read chapter 1 to Prepare interview", "Break down
  Prepare interview", "Delete task Q4 Architecture RFC"
- **Calendar:** "Add a meeting with Sam tomorrow at 3pm", "Move Standup to
  9:30am", "Delete event Standup"
- **Goals & milestones:** "Create a goal to learn TypeScript by October",
  "Set goal Launch product progress to 80%", "Complete milestone GA in Launch
  product", "Reschedule goal Launch product to December"
- **Habits:** "Start a daily habit to read", "Change Deep Focus to 3 times a
  week", "Unmark Deep Focus for yesterday", "Rename habit Deep Focus to Focus"
- **Settings, pins, navigation & sync:** "Set my work hours to 9am to 6pm",
  "Set max focus to 45 minutes", "Turn off smart reminders", "Pin a focus
  block tomorrow from 3pm to 5pm", "Unpin all pinned blocks", "Open my
  calendar", "Sync my calendar"
- **Planning:** "Plan my day" / "Plan my week" still produce the schedule
  response with settings and pinned blocks applied.

## Connect the frontend

Set `NEXT_PUBLIC_API_URL=http://localhost:8000` in `pulse/web`. The frontend's
AI adapter then routes to this backend automatically. Without it, it calls
`web/app/api/chat` (which uses `OPENROUTER_API_KEY` / `OPENAI_API_KEY` if set)
and finally falls back to the built-in local engine. Configure an LLM key in
either the backend or the frontend environment for open-ended general answers;
without a key, local workspace lookups, planning, and arithmetic still work.

## Database

Apply `../supabase/schema.sql` to your Supabase project (SQL editor or
`psql`). All tables are prefixed `pulse_` and user-scoped.
