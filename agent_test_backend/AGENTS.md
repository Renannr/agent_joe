# AGENTS.md

## Project Overview

Backend of the Joe chat app: a FastAPI service that streams the Agno-based agent
("Joe") over SSE, plus REST endpoints for session history, metrics and the agent
registry. The monorepo also contains `agent_test_frontend/` (React + Vite SPA);
this file covers the backend.

## Key Technologies

- FastAPI + Uvicorn
- Agno (agent framework); persistence through `agno.db.sqlite.SqliteDb`
  into `joe_memory.db` (SQLite, gitignored)
- pydantic-settings for configuration (`.env`)
- OpenAI API, with LMStudio as local fallback when no API key is set
- pytest for tests

## Repository Layout (backend)

```
main.py                        # uvicorn entrypoint (reload, port 8000)
src/
  server.py                    # FastAPI app; routers mounted under /api
  shared/settings.py           # pydantic-settings (.env)
  modules/
    chat/                      # SSE /chat and /chat/continue
    sessions/                  # list/history/metrics/delete; raw SQL over the
                               # agno_sessions / agno_runs tables
    agents/                    # GET /agents
    shared/                    # cross-module DTOs + pause_store
  ai_modules/agents/
    agent_joe.py               # Joe agent definition
    registry.py                # agent registry
    config/model_config.py     # model/provider wiring
    skills/                    # reusable skills (see below)
    tools/                     # tool set (see below)
```

## Setup

```bash
uv sync
```

## Environment Variables (`.env`)

- `OPENAI_API_KEY` — optional; without it the app falls back to LMStudio
- `OPENAI_MODEL` — defaults to `gpt-4o-mini`
- `LMSTUDIO_BASE_URL` / `LMSTUDIO_MODEL`
- `CHAT_DEBUG_MODE` — defaults to `true`

## Development

```bash
uv run python main.py          # uvicorn src.server:app --reload, port 8000
```

## API Endpoints

| Method | Path | Description |
| ------ | ---- | ----------- |
| POST | `/api/chat` | streams a run over SSE (pause/approval events included) |
| POST | `/api/chat/continue` | continues a paused run |
| GET | `/api/sessions?limit&offset&include_empty` | paginated session list + total |
| GET | `/api/sessions/{id}` | rebuilt history (thinking/response/tool_call_group/approval/user_input blocks) |
| GET | `/api/sessions/{id}/metrics` | aggregated token/tool stats (tokens in/out, thinking, tool calls, runs) |
| DELETE | `/api/sessions/{id}` | removes the session |
| GET | `/api/agents` | available agents |
| GET | `/health` | liveness |

## Testing

```bash
uv run pytest
```

Tests live in `__tests__/` folders next to each module. Shared fixtures are in
the root `conftest.py`: `client` (TestClient), `temp_sqlite` (minimal
agno_sessions/agno_runs schema for SQL-level tests), `fake_joe` (agent stub),
`fake_db` (stub of the sessions service `db`), `reset_pause`.

## Agent Tools

`src/ai_modules/agents/tools/` exposes: TrafilaturaTools, SleepTools,
UserControlFlowTools, ShellTools, CodingTools, PythonTools, ReasoningTools,
FileTools.

## Agent Skills

`src/ai_modules/agents/skills/`: create-agentsmd, create-skill, debug-session,
read-project, self-improve.

## Code Style

PEP 8, full type hints, docstrings for public APIs. Import order:
stdlib → third-party → local (`src.*`). Commit titles follow
`[Feature/fix/refactor/style] Brief description`.

## Known Limitations

- `pause_store` is a single in-memory slot: concurrent pauses across sessions
  overwrite each other; a real fix would pass `run_id` through
  `/chat/continue` (tracked as phase 2).
- `HIDDEN_TOOLS` (e.g. `get_user_input`) are excluded from rebuilt history so
  it mirrors the live stream.

## Web Tools Limitation

Before using web tools, Joe evaluates: `extract_text`, `crawl_website` and
similar tools are for extracting text from web pages on specific URLs already
provided — not active search engines. Direct consumption only works if access
to page structure or text is available.

## Docker

```bash
docker build -t joe-backend .
docker run -p 8000:8000 --env-file .env joe-backend
```