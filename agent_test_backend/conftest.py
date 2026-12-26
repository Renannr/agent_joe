"""Fixtures compartilhadas dos testes por módulo.

- client: TestClient do app FastAPI
- reset_pause: limpa o pause_store (dict de módulo) antes/depois de cada teste
- fake_joe: stub do agente Joe — grava chamadas e reproduz eventos pré-definidos
- fake_db: stub do SqliteDb consumido pelo sessions service
- temp_sqlite: DB temporário com o schema mínimo que o SQL de fetch_sessions usa
"""

import sqlite3
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import src.modules.chat.routes as chat_routes
import src.modules.sessions.services as sessions_services
from src.modules.shared.pause_store import reset_paused_state
from src.server import app


class _FakeJoe:
    """Stub do Joe: grava chamadas e reproduz os eventos pré-definidos."""

    def __init__(self) -> None:
        self.events: list = []
        self.arun_calls: list[dict] = []
        self.acontinue_calls: list[dict] = []

    async def arun(self, *args, **kwargs):
        self.arun_calls.append({"args": args, "kwargs": kwargs})
        for event in self.events:
            yield event

    async def acontinue_run(self, *args, **kwargs):
        self.acontinue_calls.append({"args": args, "kwargs": kwargs})
        for event in self.events:
            yield event


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture(autouse=True)
def reset_pause():
    reset_paused_state()
    yield
    reset_paused_state()


@pytest.fixture
def fake_joe(monkeypatch):
    joe = _FakeJoe()
    monkeypatch.setattr(chat_routes, "agent", joe)
    return joe


@pytest.fixture
def fake_db(monkeypatch):
    fake = SimpleNamespace(
        get_session=lambda session_id: None,
        delete_session=lambda session_id: False,
    )
    monkeypatch.setattr(sessions_services, "db", fake)
    return fake


@pytest.fixture
def temp_sqlite(monkeypatch, tmp_path):
    db_path = tmp_path / "sessions.db"
    conn = sqlite3.connect(db_path)
    conn.execute(
        "CREATE TABLE agno_sessions (session_id TEXT, created_at INTEGER)"
    )
    conn.execute(
        "CREATE TABLE agno_runs (session_id TEXT, created_at INTEGER, run_data TEXT)"
    )
    conn.commit()
    monkeypatch.setattr(sessions_services, "DB_FILE", str(db_path))
    yield conn
    conn.close()