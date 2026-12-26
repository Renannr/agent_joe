import json
from datetime import datetime, timezone
from types import SimpleNamespace

from src.modules.sessions.services import (
    _pending_blocks,
    _rebuild_history,
    _text_of,
    _tool_call_dto,
    _truncate,
    build_session_history,
    count_sessions,
    fetch_sessions,
    remove_session,
)
from src.modules.shared.models import ToolCallDTO
from src.modules.shared.pause_store import paused_state


def _msg(
    role,
    content=None,
    reasoning=None,
    tool_calls=None,
    created_at=None,
):
    return SimpleNamespace(
        role=role,
        content=content,
        reasoning_content=reasoning,
        tool_calls=tool_calls,
        created_at=created_at,
    )


def _gate(tool_call_id, tool_name, args=None):
    return SimpleNamespace(
        tool_call_id=tool_call_id,
        tool_name=tool_name,
        tool_args=args,
    )


def _gate_req(tool_call_id="tc-1", tool_name="run_shell"):
    return SimpleNamespace(
        user_input_schema=None,
        tool_execution=_gate(tool_call_id, tool_name),
        needs_confirmation=True,
    )


def _seed(conn, session_id, created_at, runs=()):
    conn.execute(
        "INSERT INTO agno_sessions (session_id, created_at) VALUES (?, ?)",
        (session_id, created_at),
    )
    for run_data, run_created_at in runs:
        conn.execute(
            "INSERT INTO agno_runs (session_id, created_at, run_data) VALUES (?, ?, ?)",
            (session_id, run_created_at, run_data),
        )
    conn.commit()


def _run_data(*messages):
    return json.dumps({"messages": list(messages)})


# --- _text_of / _truncate -------------------------------------------------


def test_text_of_variants():
    assert _text_of(None) == ""
    assert _text_of("texto") == "texto"
    assert _text_of([{"text": "a"}, {"text": "b"}]) == "a\nb"
    assert _text_of(["str part"]) == "str part"
    assert _text_of([{"other": 1}]) == ""


def test_truncate():
    assert _truncate("curto", 10) == "curto"
    assert _truncate("x" * 50, 10) == "x" * 10 + "…"


# --- _tool_call_dto --------------------------------------------------------


def test_tool_call_dto_parses_arguments():
    tc = {"id": "t1", "function": {"name": "read_file", "arguments": '{"path": "x"}'}}
    dto = _tool_call_dto(tc, frozenset())
    assert dto == ToolCallDTO(tool_name="read_file", arguments={"path": "x"})


def test_tool_call_dto_skips_hidden_malformed_and_gated():
    assert _tool_call_dto("not-a-dict", frozenset()) is None
    assert _tool_call_dto({"id": "t1", "function": {}}, frozenset()) is None
    assert (
        _tool_call_dto(
            {"id": "t1", "function": {"name": "get_user_input", "arguments": "{}"}},
            frozenset(),
        )
        is None
    )
    gated = {"id": "t1", "function": {"name": "run_shell", "arguments": "{}"}}
    assert _tool_call_dto(gated, frozenset({"t1"})) is None


def test_tool_call_dto_bad_arguments_json_yields_none_arguments():
    tc = {"id": "t1", "function": {"name": "x", "arguments": "not json"}}
    dto = _tool_call_dto(tc, frozenset())
    assert dto.tool_name == "x"
    assert dto.arguments is None


# --- _rebuild_history ------------------------------------------------------


def test_rebuild_text_with_tool_calls_orders_text_first():
    history = [
        _msg("user", content="oi"),
        _msg(
            "assistant",
            content="lendo",
            reasoning="penso",
            tool_calls=[
                {"id": "t1", "function": {"name": "read_file", "arguments": "{}"}}
            ],
        ),
    ]
    messages = _rebuild_history(history)
    assert len(messages) == 2
    assert messages[0].role == "user"
    agent = messages[1]
    assert agent.role == "agent"
    assert [b.type for b in agent.blocks] == ["thinking", "response", "tool_call_group"]
    assert agent.blocks[2].tools[0].tool_name == "read_file"
    assert agent.blocks[2].tools[0].arguments == {}


def test_rebuild_collapses_consecutive_tool_calls_across_messages():
    history = [
        _msg("user", content="oi"),
        _msg(
            "assistant",
            tool_calls=[
                {"id": "t1", "function": {"name": "read_file", "arguments": "{}"}}
            ],
        ),
        _msg(
            "assistant",
            tool_calls=[{"id": "t2", "function": {"name": "grep", "arguments": "{}"}}],
        ),
    ]
    messages = _rebuild_history(history)
    assert len(messages) == 2
    agent = messages[1]
    assert [b.type for b in agent.blocks] == ["tool_call_group"]
    assert [t.tool_name for t in agent.blocks[0].tools] == ["read_file", "grep"]


def test_rebuild_merges_consecutive_assistant_messages():
    history = [
        _msg("user", content="oi"),
        _msg("assistant", content="parte 1"),
        _msg("assistant", content="parte 2"),
    ]
    messages = _rebuild_history(history)
    assert len(messages) == 2
    assert messages[1].role == "agent"
    assert [b.type for b in messages[1].blocks] == ["response", "response"]


def test_rebuild_reasoning_closes_previous_tool_queue():
    history = [
        _msg(
            "assistant",
            tool_calls=[{"id": "t1", "function": {"name": "a", "arguments": "{}"}}],
        ),
        _msg(
            "assistant",
            reasoning="novo raciocínio",
            tool_calls=[{"id": "t2", "function": {"name": "b", "arguments": "{}"}}],
        ),
    ]
    messages = _rebuild_history(history)
    assert len(messages) == 1
    agent = messages[0]
    assert [b.type for b in agent.blocks] == [
        "tool_call_group",
        "thinking",
        "tool_call_group",
    ]


def test_rebuild_skip_tool_call_ids_drops_gated():
    history = [
        _msg(
            "assistant",
            tool_calls=[
                {"id": "t1", "function": {"name": "run_shell", "arguments": "{}"}},
                {"id": "t2", "function": {"name": "read_file", "arguments": "{}"}},
            ],
        )
    ]
    messages = _rebuild_history(history, frozenset({"t1"}))
    tools = messages[0].blocks[0].tools
    assert [t.tool_name for t in tools] == ["read_file"]


def test_rebuild_ignores_empty_messages_and_tool_role():
    history = [
        _msg("user", content="   "),
        _msg("assistant"),
        _msg("tool", content="resultado"),
    ]
    messages = _rebuild_history(history)
    assert messages == []


def test_rebuild_created_at_propagation():
    ts_user = datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)
    ts_agent2 = datetime(2026, 1, 1, 12, 6, tzinfo=timezone.utc)
    history = [
        _msg("user", content="oi", created_at=ts_user),
        _msg("assistant", content="a"),
        _msg("assistant", content="b", created_at=ts_agent2),
    ]
    messages = _rebuild_history(history)
    assert messages[0].created_at == int(ts_user.timestamp())
    assert messages[1].created_at == int(ts_agent2.timestamp())


# --- _pending_blocks --------------------------------------------------------


def test_pending_blocks_approval_first_form_last():
    form_req = SimpleNamespace(
        user_input_schema=[
            SimpleNamespace(name=None, description="sem nome", field_type=str),
            SimpleNamespace(name="confirm", description="", field_type=str),
        ],
        tool_execution=None,
        needs_confirmation=False,
    )
    blocks = _pending_blocks([_gate_req("tc-1", "run_shell"), form_req])
    assert [b.type for b in blocks] == ["approval", "user_input"]
    assert blocks[0].requests[0].tool_call_id == "tc-1"
    assert [f.field_name for f in blocks[1].fields] == ["confirm"]
    assert blocks[1].fields[0].field_description == "confirm"
    assert blocks[1].fields[0].field_type == "str"
    assert blocks[1].answered is False


def test_pending_blocks_skips_nameless_fields():
    req = SimpleNamespace(
        user_input_schema=[
            SimpleNamespace(name=None, description="x", field_type=str),
            SimpleNamespace(name=None, description="y", field_type=str),
        ],
        tool_execution=None,
        needs_confirmation=False,
    )
    assert _pending_blocks([req]) == []


def test_pending_blocks_no_approval_when_not_needed():
    req = SimpleNamespace(
        user_input_schema=None,
        tool_execution=_gate("t1", "run_shell"),
        needs_confirmation=False,
    )
    assert _pending_blocks([req]) == []


def test_pending_blocks_empty_requirements():
    assert _pending_blocks(None) == []
    assert _pending_blocks([]) == []


# --- fetch_sessions (SQL cru, DB temporário) --------------------------------


def test_fetch_sessions_orders_by_last_activity_desc(temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [(_run_data({"role": "user", "content": "a"}), 300)])
    _seed(temp_sqlite, "s2", 200, [(_run_data({"role": "user", "content": "b"}), 200)])
    sessions = fetch_sessions(limit=10, include_empty=False)
    assert [s.session_id for s in sessions] == ["s1", "s2"]


def test_fetch_sessions_name_and_preview_truncation(temp_sqlite):
    long_text = "y" * 200
    _seed(
        temp_sqlite,
        "s1",
        100,
        [(_run_data({"role": "user", "content": long_text}), 100)],
    )
    s1 = fetch_sessions(limit=10, include_empty=False)[0]
    assert s1.name == "y" * 40 + "…"
    assert s1.preview == "y" * 160 + "…"


def test_fetch_sessions_fallback_name_without_user_message(temp_sqlite):
    _seed(
        temp_sqlite,
        "s1",
        100,
        [(_run_data({"role": "assistant", "content": "x"}), 100)],
    )
    s1 = fetch_sessions(limit=10, include_empty=False)[0]
    assert s1.name == "New conversation"
    assert s1.preview == ""


def test_fetch_sessions_scans_runs_chronologically(temp_sqlite):
    runs = [
        (
            _run_data(
                {"role": "assistant", "content": "oi"},
                {"role": "user", "content": "primeira"},
            ),
            100,
        ),
        (_run_data({"role": "user", "content": "segunda"}), 200),
    ]
    _seed(temp_sqlite, "s1", 50, runs)
    s1 = fetch_sessions(limit=10, include_empty=False)[0]
    assert s1.name == "primeira"


def test_fetch_sessions_content_parts_are_joined(temp_sqlite):
    _seed(
        temp_sqlite,
        "s1",
        100,
        [(_run_data({"role": "user", "content": [{"text": "a"}, {"text": "b"}]}), 100)],
    )
    s1 = fetch_sessions(limit=10, include_empty=False)[0]
    assert s1.preview == "a\nb"


def test_fetch_sessions_include_empty_and_limit(temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [])
    _seed(temp_sqlite, "s2", 200, [(_run_data({"role": "user", "content": "b"}), 200)])
    assert [s.session_id for s in fetch_sessions(limit=10, include_empty=False)] == ["s2"]
    assert [s.session_id for s in fetch_sessions(limit=10, include_empty=True)] == ["s2", "s1"]
    assert [s.session_id for s in fetch_sessions(limit=1, include_empty=True)] == ["s2"]


def test_fetch_sessions_offset_pages_do_not_repeat(temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [(_run_data({"role": "user", "content": "a"}), 300)])
    _seed(temp_sqlite, "s2", 200, [(_run_data({"role": "user", "content": "b"}), 200)])
    _seed(temp_sqlite, "s3", 300, [(_run_data({"role": "user", "content": "c"}), 100)])
    page1 = fetch_sessions(limit=2, offset=0, include_empty=False)
    page2 = fetch_sessions(limit=2, offset=2, include_empty=False)
    assert [s.session_id for s in page1] == ["s1", "s2"]
    assert [s.session_id for s in page2] == ["s3"]
    assert not {s.session_id for s in page1} & {s.session_id for s in page2}


def test_count_sessions_respects_include_empty(temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [(_run_data({"role": "user", "content": "a"}), 100)])
    _seed(temp_sqlite, "s2", 200, [])
    assert count_sessions(include_empty=False) == 1
    assert count_sessions(include_empty=True) == 2


# --- build_session_history / remove_session ---------------------------------


def test_build_history_none_when_session_missing(fake_db):
    assert build_session_history("ghost") is None


def test_build_history_appends_pending_to_last_agent_message(fake_db):
    fake_db.get_session = lambda sid: SimpleNamespace(
        get_chat_history=lambda: [
            _msg("user", content="oi"),
            _msg("assistant", content="olá"),
        ]
    )
    paused_state.update(session_id="sess-1", run_id="r-1", requirements=[_gate_req()])
    result = build_session_history("sess-1")
    assert result is not None
    last = result.messages[-1]
    assert last.role == "agent"
    assert [b.type for b in last.blocks] == ["response", "approval"]


def test_build_history_pending_without_agent_message_creates_one(fake_db):
    fake_db.get_session = lambda sid: SimpleNamespace(
        get_chat_history=lambda: [_msg("user", content="oi")]
    )
    paused_state.update(session_id="sess-1", run_id="r-1", requirements=[_gate_req()])
    result = build_session_history("sess-1")
    assert result.messages[-1].role == "agent"
    assert [b.type for b in result.messages[-1].blocks] == ["approval"]


def test_build_history_ignores_pause_of_other_session(fake_db):
    fake_db.get_session = lambda sid: SimpleNamespace(
        get_chat_history=lambda: [
            _msg("user", content="oi"),
            _msg("assistant", content="olá"),
        ]
    )
    paused_state.update(session_id="outro", run_id="r-1", requirements=[_gate_req()])
    result = build_session_history("sess-1")
    assert all(b.type != "approval" for m in result.messages for b in m.blocks)


def test_build_history_gated_tool_call_omitted_from_history(fake_db):
    fake_db.get_session = lambda sid: SimpleNamespace(
        get_chat_history=lambda: [
            _msg("user", content="apaga"),
            _msg(
                "assistant",
                tool_calls=[
                    {"id": "tc-1", "function": {"name": "run_shell", "arguments": "{}"}}
                ],
            ),
        ]
    )
    paused_state.update(session_id="sess-1", run_id="r-1", requirements=[_gate_req()])
    result = build_session_history("sess-1")
    # assistant fica sem blocos (tool gated dropped) e é filtrado;
    # o approval pendura numa nova mensagem agent
    assert [m.role for m in result.messages] == ["user", "agent"]
    assert [b.type for b in result.messages[-1].blocks] == ["approval"]


def test_remove_session_passthrough(fake_db):
    fake_db.delete_session = lambda sid: True
    assert remove_session("s1") is True
    fake_db.delete_session = lambda sid: False
    assert remove_session("s1") is False