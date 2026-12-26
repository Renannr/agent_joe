import json
import sqlite3
from datetime import datetime
from typing import Optional

from agno.db.sqlite import SqliteDb

from src.modules.sessions.models import (
    BlockDTO,
    MessageDTO,
    SessionHistoryResponse,
    SessionMetricsResponse,
    SessionSummary,
)
from src.modules.shared.models import (
    ApprovalRequestDTO,
    ToolCallDTO,
    UserInputFieldDTO,
)
from src.modules.shared.pause_store import paused_state

DB_FILE = "joe_memory.db"

db = SqliteDb(db_file=DB_FILE)

# Tools that never appear in the live tool-call queue should not appear here
# either, so the reconstructed history matches what the user saw in real time.
HIDDEN_TOOLS = {"get_user_input"}


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_FILE, timeout=15)
    conn.row_factory = sqlite3.Row
    return conn


def _empty_filter(include_empty: bool) -> str:
    return (
        ""
        if include_empty
        else "WHERE EXISTS (SELECT 1 FROM agno_runs r WHERE r.session_id = s.session_id)"
    )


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


def fetch_sessions(
    limit: int, offset: int = 0, include_empty: bool = False
) -> list[SessionSummary]:
    conn = _connect()
    try:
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
            {_empty_filter(include_empty)}
            ORDER BY COALESCE(last_run_at, s.created_at) DESC, s.session_id DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        ).fetchall()

        sessions = []
        for row in rows:
            preview = _first_user_message(conn, row["session_id"]) or ""
            sessions.append(
                SessionSummary(
                    session_id=row["session_id"],
                    name=_truncate(preview, 40) or "New conversation",
                    preview=_truncate(preview, 160),
                    created_at=int(row["created_at"]),
                    last_activity=int(row["last_run_at"] or row["created_at"]),
                    run_count=int(row["run_count"]),
                )
            )
        return sessions
    finally:
        conn.close()


def count_sessions(include_empty: bool) -> int:
    """Total sessions matching the list filter — sidebar counter."""
    conn = _connect()
    try:
        row = conn.execute(
            f"SELECT COUNT(*) AS n FROM agno_sessions s {_empty_filter(include_empty)}"
        ).fetchone()
        return int(row["n"])
    finally:
        conn.close()


def build_session_metrics(session_id: str) -> Optional[SessionMetricsResponse]:
    """Aggregated token/tool stats over the session's runs; None if unknown."""
    conn = _connect()
    try:
        exists = conn.execute(
            "SELECT 1 FROM agno_sessions WHERE session_id = ?", (session_id,)
        ).fetchone()
        if exists is None:
            return None
        rows = conn.execute(
            "SELECT run_data FROM agno_runs WHERE session_id = ?",
            (session_id,),
        ).fetchall()
    finally:
        conn.close()

    tokens_in = tokens_out = total_tokens = thinking_tokens = tool_calls = 0
    for row in rows:
        try:
            data = json.loads(row["run_data"])
        except (json.JSONDecodeError, TypeError):
            continue
        metrics = data.get("metrics") or {}
        tokens_in += int(metrics.get("input_tokens") or 0)
        tokens_out += int(metrics.get("output_tokens") or 0)
        total_tokens += int(metrics.get("total_tokens") or 0)
        thinking_tokens += int(metrics.get("reasoning_tokens") or 0)
        tool_calls += len(data.get("tools") or [])

    return SessionMetricsResponse(
        session_id=session_id,
        tokens_in=tokens_in,
        tokens_out=tokens_out,
        total_tokens=total_tokens,
        thinking_tokens=thinking_tokens,
        tool_calls=tool_calls,
        runs=len(rows),
    )


def _tool_call_dto(
    tool_call, skip_tool_call_ids: frozenset[str]
) -> Optional[ToolCallDTO]:
    """Converts an agno tool-call dict to the DTO; None if hidden/malformed."""
    if not isinstance(tool_call, dict):
        return None
    if tool_call.get("id") in skip_tool_call_ids:
        # Gated call still awaiting approval: the live stream emits no tool
        # row for it, so history must mirror that after a refresh.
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


def _rebuild_history(
    history, skip_tool_call_ids: frozenset[str] = frozenset()
) -> list[MessageDTO]:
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

    skip_tool_call_ids: tool calls gated awaiting approval — the live stream
    shows no tool row for them, so history drops them too (the approval block
    rebuilt from the pause slot carries the same information).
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
            tool_dtos = [
                dto
                for dto in (_tool_call_dto(tc, skip_tool_call_ids) for tc in raw_tools)
                if dto
            ]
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


def _pending_blocks(requirements) -> list[BlockDTO]:
    """Rebuilds pause blocks mirroring the live SSE events — after a page
    refresh, history is the only way the approval box (or form) comes back.
    """
    if not requirements:
        return []

    blocks: list[BlockDTO] = []
    requests: list[ApprovalRequestDTO] = []
    fields: list[UserInputFieldDTO] = []
    for req in requirements:
        if req.user_input_schema:
            for field in req.user_input_schema:
                # Nameless fields can't round-trip through /chat/continue
                # (values are keyed by name), so they are skipped.
                if not field.name:
                    continue
                fields.append(
                    UserInputFieldDTO(
                        field_name=field.name,
                        field_description=field.description or field.name,
                        field_type=(
                            str(field.field_type.__name__)
                            if field.field_type
                            else "str"
                        ),
                    )
                )
        if req.tool_execution is not None and req.needs_confirmation:
            requests.append(
                ApprovalRequestDTO(
                    tool_call_id=req.tool_execution.tool_call_id,
                    tool_name=req.tool_execution.tool_name,
                    arguments=req.tool_execution.tool_args or None,
                )
            )

    # Same order as the live stream: approvals first, form last.
    if requests:
        blocks.append(BlockDTO(type="approval", requests=requests))
    if fields:
        blocks.append(BlockDTO(type="user_input", fields=fields, answered=False))
    return blocks


def build_session_history(session_id: str) -> Optional[SessionHistoryResponse]:
    """Rebuilt history plus any pending pause blocks; None when not found."""
    session = db.get_session(session_id)
    if session is None:
        return None
    history = session.get_chat_history() or []

    # Pending pause for this session (chat router's in-memory slot): without
    # it, a refresh mid-approval swallows the box for good.
    is_paused = paused_state["session_id"] == session_id
    requirements = paused_state["requirements"] if is_paused else None
    skip_ids = frozenset(
        r.tool_execution.tool_call_id
        for r in (requirements or [])
        if r.tool_execution is not None and r.needs_confirmation
    )

    messages = _rebuild_history(history, skip_ids)
    pending = _pending_blocks(requirements)
    if pending:
        # The pause hangs off the last agent message — where the box appeared
        # in the live stream (thinking → tools → approval).
        if messages and messages[-1].role == "agent":
            messages[-1].blocks.extend(pending)
        else:
            messages.append(MessageDTO(role="agent", blocks=pending))

    return SessionHistoryResponse(
        session_id=session_id,
        messages=messages,
    )


def remove_session(session_id: str) -> bool:
    return db.delete_session(session_id)