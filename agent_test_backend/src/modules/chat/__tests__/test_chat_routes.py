import json
from types import SimpleNamespace

from agno.agent import RunEvent

from src.modules.chat.routes import MAX_AUTO_CONTINUES
from src.modules.shared.pause_store import paused_state


def _event(event_type, **fields):
    return SimpleNamespace(event=event_type, **fields)


def _events(body: str) -> list[dict]:
    return [
        json.loads(line[6:])
        for line in body.splitlines()
        if line.startswith("data: ")
    ]


def _tool(tool_call_id="tc-1", tool_name="run_shell", args=None):
    return SimpleNamespace(
        tool_call_id=tool_call_id,
        tool_name=tool_name,
        tool_args=args,
    )


def _pause_req(*, schema=None, gate=None, needs_confirmation=False):
    return SimpleNamespace(
        user_input_schema=schema,
        tool_execution=gate,
        needs_confirmation=needs_confirmation,
    )


class _RecordedReq:
    """Requirement fake que registra confirm/reject (testes de continue)."""

    def __init__(self, schema=None, gate=None, needs_confirmation=False):
        self.user_input_schema = schema
        self.tool_execution = gate
        self.needs_confirmation = needs_confirmation
        self.confirmed = False
        self.rejected = False

    def confirm(self):
        self.confirmed = True

    def reject(self):
        self.rejected = True


def test_chat_streams_thinking_before_response(client, fake_joe):
    fake_joe.events = [
        _event(RunEvent.run_content, reasoning_content="penso", content="respondo"),
    ]
    res = client.post("/api/chat", json={"message": "oi"})
    assert res.status_code == 200
    assert _events(res.text) == [
        {"type": "thinking", "content": "penso"},
        {"type": "response", "content": "respondo"},
    ]
    call = fake_joe.arun_calls[0]
    assert call["args"] == ("oi",)
    assert call["kwargs"]["session_id"] is None
    assert call["kwargs"]["stream"] is True


def test_chat_tool_call_event(client, fake_joe):
    fake_joe.events = [
        _event(
            RunEvent.tool_call_started,
            tool=SimpleNamespace(tool_name="read_file", tool_args={"path": "x"}),
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == [
        {"type": "tool_call", "tool_name": "read_file", "arguments": {"path": "x"}},
    ]


def test_chat_hides_get_user_input_tool_call(client, fake_joe):
    fake_joe.events = [
        _event(
            RunEvent.tool_call_started,
            tool=SimpleNamespace(tool_name="get_user_input", tool_args={}),
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == []


def test_chat_error_and_cancelled_events(client, fake_joe):
    fake_joe.events = [_event(RunEvent.run_error, content="falhou")]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == [{"type": "error", "content": "falhou"}]

    fake_joe.events = [_event(RunEvent.tool_call_error, error="tool quebrou")]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == [{"type": "error", "content": "tool quebrou"}]

    fake_joe.events = [_event(RunEvent.run_cancelled, reason="cancelado")]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == [{"type": "error", "content": "cancelado"}]


def test_chat_tool_call_error_dump_is_summarized(client, fake_joe):
    dump = (
        "1 validation error for ReasoningTools.think\n"
        "next_action\n"
        "  Unexpected keyword argument [type=unexpected_keyword_argument, "
        "input_value='continue', input_type=str]\n"
        "    For further information visit https://errors.pydantic.dev/2.13/v/unexpected_keyword_argument"
    )
    fake_joe.events = [
        _event(
            RunEvent.tool_call_error,
            tool=SimpleNamespace(tool_name="think"),
            error=dump,
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == [
        {
            "type": "error",
            "content": "Tool 'think' call failed: unexpected keyword argument on 'next_action'.",
        },
    ]


def test_chat_tool_call_error_without_tool_falls_back(client, fake_joe):
    dump = (
        "1 validation error for SomeTool.method\n"
        "weird_field\n"
        "  Field required [type=missing, input_value={}, input_type=dict]"
    )
    fake_joe.events = [_event(RunEvent.tool_call_error, error=dump)]
    res = client.post("/api/chat", json={"message": "oi"})
    (event,) = _events(res.text)
    assert event["type"] == "error"
    assert event["content"] == "Tool call failed: field required on 'weird_field'."


def test_chat_pause_emits_approval_and_fills_state(client, fake_joe):
    req = _pause_req(gate=_tool(), needs_confirmation=True)
    fake_joe.events = [
        _event(
            RunEvent.run_paused,
            run_id="run-1",
            session_id="sess-1",
            requirements=[req],
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == [
        {
            "type": "approval",
            "tool_call_id": "tc-1",
            "tool_name": "run_shell",
            "arguments": {},
        },
    ]
    assert paused_state["run_id"] == "run-1"
    assert paused_state["session_id"] == "sess-1"
    assert paused_state["requirements"] == [req]


def test_chat_pause_user_input_skips_nameless_fields(client, fake_joe):
    schema = [
        SimpleNamespace(name=None, description="sem nome", field_type=str),
        SimpleNamespace(name="confirm", description=None, field_type=str),
    ]
    fake_joe.events = [
        _event(
            RunEvent.run_paused,
            run_id="r-1",
            session_id="s-1",
            requirements=[_pause_req(schema=schema)],
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi"})
    assert _events(res.text) == [
        {
            "type": "user_input",
            "fields": [
                {
                    "field_name": "confirm",
                    "field_description": "confirm",
                    "field_type": "str",
                }
            ],
        },
    ]


def test_chat_pause_first_schema_wins_the_form(client, fake_joe):
    req_a = _pause_req(
        schema=[SimpleNamespace(name="a", description=None, field_type=str)]
    )
    req_b = _pause_req(
        schema=[SimpleNamespace(name="b", description=None, field_type=str)]
    )
    fake_joe.events = [
        _event(
            RunEvent.run_paused,
            run_id="r-1",
            session_id="s-1",
            requirements=[req_a, req_b],
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi"})
    events = _events(res.text)
    assert len(events) == 1
    assert events[0]["type"] == "user_input"
    assert [f["field_name"] for f in events[0]["fields"]] == ["a"]


def test_chat_auto_approve_confirms_and_continues_in_same_stream(client, fake_joe):
    req = _RecordedReq(gate=_tool(), needs_confirmation=True)
    fake_joe.events = [
        _event(
            RunEvent.run_paused,
            run_id="run-1",
            session_id="sess-1",
            requirements=[req],
        ),
    ]

    async def _continued(*args, **kwargs):
        fake_joe.acontinue_calls.append({"args": args, "kwargs": kwargs})
        yield _event(RunEvent.run_content, reasoning_content=None, content="executado")

    fake_joe.acontinue_run = _continued

    res = client.post("/api/chat", json={"message": "oi", "auto_approve": True})
    # The pause stays invisible (no approval event); what surfaces is the
    # continued stream's output.
    assert _events(res.text) == [{"type": "response", "content": "executado"}]
    assert req.confirmed is True
    assert len(fake_joe.acontinue_calls) == 1
    kwargs = fake_joe.acontinue_calls[0]["kwargs"]
    assert kwargs["run_id"] == "run-1"
    assert kwargs["session_id"] == "sess-1"
    assert kwargs["requirements"] == [req]
    # Continued run completed: the pause slot is cleared.
    assert paused_state["requirements"] is None


def test_chat_auto_approve_leaves_questions_to_the_user(client, fake_joe):
    schema = [SimpleNamespace(name="confirm", description="?", field_type=str)]
    fake_joe.events = [
        _event(
            RunEvent.run_paused,
            run_id="r-1",
            session_id="s-1",
            requirements=[_pause_req(schema=schema)],
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi", "auto_approve": True})
    assert _events(res.text) == [
        {
            "type": "user_input",
            "fields": [
                {
                    "field_name": "confirm",
                    "field_description": "?",
                    "field_type": "str",
                }
            ],
        },
    ]
    assert fake_joe.acontinue_calls == []
    # A question pause stays in the slot: it resolves via /chat/continue.
    assert paused_state["requirements"] is not None


def test_chat_auto_approve_cap_falls_back_to_manual(client, fake_joe):
    # The fake replays the same pause on every continue: the model "insists"
    # on gated calls forever; the cap must hand the pause back to the user.
    req = _RecordedReq(gate=_tool(), needs_confirmation=True)
    fake_joe.events = [
        _event(
            RunEvent.run_paused,
            run_id="r-1",
            session_id="s-1",
            requirements=[req],
        ),
    ]
    res = client.post("/api/chat", json={"message": "oi", "auto_approve": True})
    assert len(fake_joe.acontinue_calls) == MAX_AUTO_CONTINUES
    events = _events(res.text)
    assert len(events) == 1
    assert events[0]["type"] == "approval"
    assert events[0]["tool_call_id"] == "tc-1"


def test_chat_continue_without_pause_returns_400(client):
    res = client.post("/api/chat/continue", json={"session_id": "s-1"})
    assert res.status_code == 400


def test_chat_continue_missing_decision_returns_400(client):
    req = _RecordedReq(gate=_tool(tool_name="run_shell"), needs_confirmation=True)
    paused_state.update(run_id="run-1", session_id="sess-1", requirements=[req])
    res = client.post("/api/chat/continue", json={"session_id": "sess-1"})
    assert res.status_code == 400
    assert "run_shell" in res.json()["detail"]


def test_chat_continue_approve_resumes_and_resets(client, fake_joe):
    req = _RecordedReq(gate=_tool(), needs_confirmation=True)
    paused_state.update(run_id="run-1", session_id="sess-1", requirements=[req])
    fake_joe.events = [
        _event(RunEvent.run_content, reasoning_content=None, content="executado")
    ]
    res = client.post(
        "/api/chat/continue",
        json={
            "session_id": "sess-1",
            "decisions": [{"tool_call_id": "tc-1", "decision": "approve"}],
        },
    )
    assert res.status_code == 200
    assert _events(res.text) == [{"type": "response", "content": "executado"}]
    assert req.confirmed is True
    kwargs = fake_joe.acontinue_calls[0]["kwargs"]
    assert kwargs["run_id"] == "run-1"
    assert kwargs["session_id"] == "sess-1"
    assert kwargs["requirements"] == [req]
    assert paused_state["requirements"] is None


def test_chat_continue_reject_and_field_values(client, fake_joe):
    field = SimpleNamespace(name="confirm", description="?", field_type=str, value=None)
    form_req = _RecordedReq(schema=[field])
    gate_req = _RecordedReq(
        gate=_tool(tool_call_id="tc-2", tool_name="write_file"),
        needs_confirmation=True,
    )
    paused_state.update(run_id="run-2", session_id="sess-2", requirements=[form_req, gate_req])
    fake_joe.events = [
        _event(RunEvent.run_content, reasoning_content=None, content="ok")
    ]
    res = client.post(
        "/api/chat/continue",
        json={
            "session_id": "sess-2",
            "field_values": {"confirm": "true"},
            "decisions": [{"tool_call_id": "tc-2", "decision": "reject"}],
        },
    )
    assert res.status_code == 200
    assert field.value == "true"
    assert gate_req.rejected is True
    assert gate_req.confirmed is False
    assert len(fake_joe.acontinue_calls) == 1