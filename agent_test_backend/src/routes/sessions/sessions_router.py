import json
import sqlite3
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from agno.db.sqlite import SqliteDb

from src.routes.sessions.models import (
    BlockDTO,
    MessageDTO,
    SessionHistoryResponse,
    SessionListResponse,
    SessionSummary,
    ToolCallDTO,
)

sessions_router = APIRouter()

DB_FILE = "joe_memory.db"

db = SqliteDb(db_file=DB_FILE)

# Tools that never appear in the live tool-call queue should not appear here
# either, so the reconstructed history matches what the user saw in real time.
HIDDEN_TOOLS = {"get_user_input"}


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_FILE, timeout=15)
    conn.row_factory = sqlite3.Row
    return conn


def _text_of(content) -> str:
    """Extracts text from a message content (str, list of parts or None)."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for part in content:
            if isinstance(part, dict):
                text = part.get("text")
                if text:
                    parts.append(str(text))
            elif isinstance(part, str):
                parts.append(part)
        return "\n".join(parts)
    return str(content)


def _truncate(text: str, max_len: int) -> str:
    if len(text) <= max_len:
        return text
    return text[:max_len].rstrip() + "…"


def _first_user_message(conn: sqlite3.Connection, session_id: str) -> Optional[str]:
    """First user message of a session, scanning runs in chronological order."""
    rows = conn.execute(
        "SELECT run_data FROM agno_runs WHERE session_id = ? "
        "ORDER BY created_at ASC, rowid ASC",
        (session_id,),
    ).fetchall()
    for row in rows:
        try:
            data = json.loads(row["run_data"])
        except (json.JSONDecodeError, TypeError):
            continue
        for message in data.get("messages") or []:
            if message.get("role") == "user":
                text = _text_of(message.get("content")).strip()
                if text:
                    return text
    return None


@sessions_router.get("/sessions", response_model=SessionListResponse)
def list_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    include_empty: bool = Query(
        default=False,
        description="Include sessions that have no runs yet (e.g. abandoned page loads).",
    ),
) -> SessionListResponse:
    conn = _connect()
    try:
        where = (
            ""
            if include_empty
            else "WHERE EXISTS (SELECT 1 FROM agno_runs r WHERE r.session_id = s.session_id)"
        )
        rows = conn.execute(
            f"""
            SELECT
                s.session_id,
                s.created_at,
                (SELECT COUNT(*) FROM agno_runs r
                  WHERE r.session_id = s.session_id) AS run_count,
                (SELECT MAX(created_at) FROM agno_runs r
                  WHERE r.session_id = s.session_id) AS last_run_at
            FROM agno_sessions s
            {where}
            ORDER BY COALESCE(last_run_at, s.created_at) DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()

        sessions = []
        for row in rows:
            preview = _first_user_message(conn, row["session_id"]) or ""
            sessions.append(
                SessionSummary(
                    session_id=row["session_id"],
                    name=_truncate(preview, 40) or "Nova conversa",
                    preview=_truncate(preview, 160),
                    created_at=int(row["created_at"]),
                    last_activity=int(row["last_run_at"] or row["created_at"]),
                    run_count=int(row["run_count"]),
                )
            )
        return SessionListResponse(sessions=sessions)
    finally:
        conn.close()


def _tool_call_dto(tool_call) -> Optional[ToolCallDTO]:
    """Converts an agno tool-call dict to the DTO; None if hidden/malformed."""
    if not isinstance(tool_call, dict):
        return None
    function = tool_call.get("function") or {}
    name = str(function.get("name") or "")
    if not name or name in HIDDEN_TOOLS:
        return None
    arguments = function.get("arguments")
    if isinstance(arguments, str):
        try:
            arguments = json.loads(arguments)
        except json.JSONDecodeError:
            arguments = None
    if not isinstance(arguments, dict):
        arguments = None
    return ToolCallDTO(tool_name=name, arguments=arguments)


def _created_at(message) -> Optional[int]:
    """Epoch seconds of an agno message; None when absent/malformed."""
    ts = getattr(message, "created_at", None)
    if isinstance(ts, datetime):
        return int(ts.timestamp())
    if isinstance(ts, (int, float)):
        return int(ts)
    return None


def _rebuild_history(history) -> list[MessageDTO]:
    """Converts agno Messages (user/assistant) into the frontend block shape.

    Mirrors the live stream so a loaded conversation renders like the real one:
    - assistant reasoning_content -> thinking block
    - consecutive tool calls (even across several assistant messages) collapse
      into a single tool_call_group block
    - text -> response block; when the same message also carries tool calls the
      text comes first and the group closes after it
    - consecutive assistant messages merge into one agent message (the gap
      between two user messages)
    - created_at rides along: the user message keeps its own (when it was
      sent); the merged agent message keeps the latest one (when the
      response landed)
    """
    messages: list[MessageDTO] = []
    current_agent: Optional[MessageDTO] = None
    pending_tools: list[ToolCallDTO] = []

    def flush_tools() -> None:
        nonlocal pending_tools
        if pending_tools and current_agent is not None:
            current_agent.blocks.append(
                BlockDTO(type="tool_call_group", tools=pending_tools)
            )
        pending_tools = []

    def ensure_agent() -> MessageDTO:
        nonlocal current_agent
        if current_agent is None:
            current_agent = MessageDTO(role="agent", blocks=[])
            messages.append(current_agent)
        return current_agent

    for message in history:
        role = getattr(message, "role", None)
        text = _text_of(getattr(message, "content", None))
        ts = _created_at(message)

        if role == "user":
            flush_tools()
            current_agent = None
            if text.strip():
                messages.append(
                    MessageDTO(
                        role="user",
                        blocks=[BlockDTO(type="response", content=text)],
                        created_at=ts,
                    )
                )
        elif role == "assistant":
            agent = ensure_agent()
            if ts is not None:
                agent.created_at = ts
            reasoning = getattr(message, "reasoning_content", None)
            raw_tools = getattr(message, "tool_calls", None) or []
            if reasoning:
                # New reasoning means a new turn started: close the previous
                # turn's tool queue first, so thinking/tools stay interleaved
                # like the live stream (reasoning -> tool -> reasoning -> ...).
                flush_tools()
                agent.blocks.append(BlockDTO(type="thinking", content=str(reasoning)))
            tool_dtos = [dto for dto in (_tool_call_dto(tc) for tc in raw_tools) if dto]
            if tool_dtos:
                if text.strip():
                    agent.blocks.append(BlockDTO(type="response", content=text))
                pending_tools.extend(tool_dtos)
            else:
                flush_tools()
                if text.strip():
                    agent.blocks.append(BlockDTO(type="response", content=text))
        # role == "tool" (results) is ignored — the frontend never rendered
        # tool results, live or historical.

    flush_tools()
    return [message for message in messages if message.blocks]


@sessions_router.get("/sessions/{session_id}", response_model=SessionHistoryResponse)
def get_session_history(session_id: str) -> SessionHistoryResponse:
    session = db.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")
    history = session.get_chat_history() or []
    return SessionHistoryResponse(
        session_id=session_id,
        messages=_rebuild_history(history),
    )


@sessions_router.delete("/sessions/{session_id}", status_code=204)
def delete_session(session_id: str) -> None:
    try:
        deleted = db.delete_session(session_id)
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to delete session: {exc}"
        ) from exc
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")