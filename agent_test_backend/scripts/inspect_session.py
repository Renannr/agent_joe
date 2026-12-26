"""Debug CLI: inspect Joe sessions straight from joe_memory.db.

Shows the raw run_data the sessions API drops on purpose (tool results, error
dumps, model metadata), so a session can be debugged without the front.
Read-only: the DB is opened in `mode=ro`.

Usage (CWD-independent):
    uv run python scripts/inspect_session.py <session_id>
    uv run python scripts/inspect_session.py <session_id> --tools
    uv run python scripts/inspect_session.py <session_id> --errors
    uv run python scripts/inspect_session.py <session_id> --raw <run_id>
"""

import argparse
import json
import sqlite3
import sys
from pathlib import Path
from typing import Any

# Windows consoles default to cp850/cp1252 and crash on model output; force utf-8.
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

DB_FILE = Path(__file__).resolve().parents[1] / "joe_memory.db"
PREVIEW = 200
RESULT_PREVIEW = 300
ERROR_MARKERS = ("error", "failed", "exception", "traceback")


def _text(content: Any) -> str:
    """Message content may be str, list of parts or None (agno shape)."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for part in content:
            if isinstance(part, dict) and part.get("text"):
                parts.append(str(part["text"]))
            elif isinstance(part, str):
                parts.append(part)
        return "\n".join(parts)
    return str(content)


def _clip(text: str, limit: int = PREVIEW) -> str:
    flat = " ".join(text.split())
    return flat if len(flat) <= limit else flat[:limit] + "…"


def load_runs(session_id: str) -> list[sqlite3.Row]:
    if not DB_FILE.exists():
        sys.exit(f"DB not found: {DB_FILE}")
    conn = sqlite3.connect(f"file:{DB_FILE}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    try:
        return conn.execute(
            "SELECT run_id, status, run_data, created_at FROM agno_runs "
            "WHERE session_id = ? ORDER BY created_at",
            (session_id,),
        ).fetchall()
    finally:
        conn.close()


def _run_data(row: sqlite3.Row) -> dict:
    raw = row["run_data"]
    if isinstance(raw, str):
        return json.loads(raw)
    return raw or {}


def _messages(data: dict) -> list[dict]:
    return data.get("messages") or []


def _call_names(messages: list[dict]) -> dict[str, str]:
    names: dict[str, str] = {}
    for m in messages:
        for tc in m.get("tool_calls") or []:
            names[tc.get("id")] = (tc.get("function") or {}).get("name", "?")
    return names


def view_session(rows: list[sqlite3.Row]) -> None:
    print(f"{len(rows)} run(s)")
    for i, row in enumerate(rows):
        msgs = _messages(_run_data(row))
        print(
            f"\n=== run {i + 1}/{len(rows)} {row['run_id']} "
            f"(status={row['status']}, created_at={row['created_at']}, "
            f"messages={len(msgs)}) ==="
        )
        for m in msgs:
            role = m.get("role")
            content = _text(m.get("content"))
            if role == "system":
                print(f"[system] {_clip(content, 120)}")
            if content.strip():
                print(f"[{role}] {_clip(content)}")
            for tc in m.get("tool_calls") or []:
                fn = tc.get("function") or {}
                print(
                    f"[{role}] tool_call: {fn.get('name')} "
                    f"args={_clip(str(fn.get('arguments')), RESULT_PREVIEW)}"
                )


def view_tools(rows: list[sqlite3.Row]) -> None:
    for row in rows:
        msgs = _messages(_run_data(row))
        names = _call_names(msgs)
        print(f"=== run {row['run_id']} (status={row['status']}) ===")
        for m in msgs:
            for tc in m.get("tool_calls") or []:
                fn = tc.get("function") or {}
                print(
                    f"[call] {fn.get('name')} "
                    f"args={_clip(str(fn.get('arguments')), RESULT_PREVIEW)}"
                )
            if m.get("role") == "tool":
                name = names.get(m.get("tool_call_id"), m.get("tool_name") or "?")
                print(f"[result {name}] {_clip(_text(m.get('content')), RESULT_PREVIEW)}")


def view_errors(rows: list[sqlite3.Row]) -> None:
    found = 0
    for row in rows:
        msgs = _messages(_run_data(row))
        names = _call_names(msgs)
        for m in msgs:
            text = _text(m.get("content"))
            if m.get("role") != "tool":
                continue
            if not any(marker in text.lower() for marker in ERROR_MARKERS):
                continue
            found += 1
            name = names.get(m.get("tool_call_id"), m.get("tool_name") or "?")
            print(f"[run {row['run_id']}] [tool {name}] {_clip(text, RESULT_PREVIEW)}")
    if not found:
        print("nenhum resultado de tool com cara de erro")


def view_raw(rows: list[sqlite3.Row], run_id: str) -> None:
    for row in rows:
        if row["run_id"] == run_id:
            print(json.dumps(_run_data(row), indent=2, ensure_ascii=False))
            return
    known = ", ".join(r["run_id"] for r in rows) or "(nenhum)"
    sys.exit(f"run_id '{run_id}' nao encontrado. Runs da sessao: {known}")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="inspect_session",
        description="Inspect Joe session runs from joe_memory.db (read-only).",
    )
    parser.add_argument(
        "session_id",
        help="session id (the one in the front URL: /chat/<session_id>)",
    )
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--tools", action="store_true", help="only tool calls and results")
    group.add_argument("--errors", action="store_true", help="only tool results that look like errors")
    group.add_argument("--raw", metavar="RUN_ID", help="full JSON of one run")
    args = parser.parse_args()

    rows = load_runs(args.session_id)
    if not rows:
        sys.exit(f"session '{args.session_id}' has no runs in {DB_FILE}")
    if args.raw:
        view_raw(rows, args.raw)
    elif args.tools:
        view_tools(rows)
    elif args.errors:
        view_errors(rows)
    else:
        view_session(rows)


if __name__ == "__main__":
    main()