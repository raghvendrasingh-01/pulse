# Pulse API

FastAPI backend for Pulse — the AI Chief of Staff.

## What's inside

| Path | Purpose |
|------|---------|
| `app/main.py` | App entrypoint, CORS, router wiring |
| `app/config.py` | Env-driven settings |
| `app/schemas.py` | Pydantic models (camelCase — identical to the frontend payloads) |
| `app/intelligence/` | The AI engine: `priority`, `risk`, `scheduler`, `planner`, `breakdown`, `insights` |
| `app/llm.py` | Optional OpenAI/OpenRouter adapter (answers free-form questions with conversation history and task tools when a key is set) |
| `app/supabase.py` | Async PostgREST client (service-role) |
| `app/routers/` | `health`, `ai` (stateless), `storage`, and generated CRUD resources |

The **AI routes are stateless** — tasks and events arrive in the request body,
so they work with or without a database. The engine is in parity with the
frontend TypeScript implementation:

- **Priority & risk** — workload-aware scores, deadline-risk from real free
  calendar time, and JavaScript-compatible rounding for identical numbers.
- **Smart scheduler** — multi-day work depletion, deadline-day deferral for
  non-urgent tasks, pinned blocks, and configurable day/focus/break settings.
- **Planner & task analysis** — conversational chat that answers arbitrary
  questions (workspace lookups, deadlines, calendar, goals, habits, summaries,
  arithmetic, or general Q&A via an LLM), produces schedules/mutations for
  planning requests, estimate correction, subtask templates, best-slot
  suggestions, and milestone templates (internship, fitness, launch, learning,
  exams).
- **Insights** — productivity score, overload/burnout detection, daily
  briefing, and the proactive suggestion feed.

### AI endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/ai/chat` | Free-form chat reply (history + workspace context), chips, optional schedule, and LLM task mutations |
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
behavior, goal templates, and insights without requiring Supabase or an LLM key.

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
