import json
from types import SimpleNamespace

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


def _run_data(*texts):
    return json.dumps({"messages": [{"role": "user", "content": t} for t in texts]})


def test_list_sessions_shape_filtering_and_truncation(client, temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [(_run_data("ola"), 150), (_run_data("outra"), 200)])
    _seed(temp_sqlite, "s2", 90, [])
    res = client.get("/api/sessions?limit=10")
    assert res.status_code == 200
    body = res.json()
    assert [s["session_id"] for s in body["sessions"]] == ["s1"]
    s1 = body["sessions"][0]
    assert s1["name"] == "ola"
    assert s1["preview"] == "ola"
    assert s1["run_count"] == 2
    assert s1["created_at"] == 100
    assert s1["last_activity"] == 200


def test_list_sessions_include_empty_and_fallback_name(client, temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [])
    res = client.get("/api/sessions?limit=10&include_empty=true")
    body = res.json()
    assert [s["session_id"] for s in body["sessions"]] == ["s1"]
    assert body["sessions"][0]["name"] == "New conversation"
    assert body["sessions"][0]["preview"] == ""


def test_list_sessions_ordering_and_limit(client, temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [(_run_data("a"), 300)])
    _seed(temp_sqlite, "s2", 200, [(_run_data("b"), 200)])
    res = client.get("/api/sessions?limit=10")
    assert [s["session_id"] for s in res.json()["sessions"]] == ["s1", "s2"]
    res = client.get("/api/sessions?limit=1")
    assert [s["session_id"] for s in res.json()["sessions"]] == ["s1"]


def test_list_sessions_offset_and_total(client, temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [(_run_data("a"), 300)])
    _seed(temp_sqlite, "s2", 200, [(_run_data("b"), 200)])
    _seed(temp_sqlite, "s3", 300, [(_run_data("c"), 100)])
    body = client.get("/api/sessions?limit=2&offset=0").json()
    assert [s["session_id"] for s in body["sessions"]] == ["s1", "s2"]
    assert body["total"] == 3
    body = client.get("/api/sessions?limit=2&offset=2").json()
    assert [s["session_id"] for s in body["sessions"]] == ["s3"]


def test_get_session_history(client, fake_db):
    fake_db.get_session = lambda sid: SimpleNamespace(
        get_chat_history=lambda: [
            _msg("user", content="oi"),
            _msg("assistant", content="olá", reasoning="penso"),
        ]
    )
    res = client.get("/api/sessions/sess-1")
    assert res.status_code == 200
    body = res.json()
    assert body["session_id"] == "sess-1"
    messages = body["messages"]
    assert messages[0]["role"] == "user"
    assert messages[0]["blocks"][0]["type"] == "response"
    assert messages[0]["blocks"][0]["content"] == "oi"
    assert messages[1]["role"] == "agent"
    assert [b["type"] for b in messages[1]["blocks"]] == ["thinking", "response"]


def test_get_session_history_404(client, fake_db):
    res = client.get("/api/sessions/sess-fantasma")
    assert res.status_code == 404


def test_get_session_history_with_pending_pause(client, fake_db):
    fake_db.get_session = lambda sid: SimpleNamespace(
        get_chat_history=lambda: [
            _msg("user", content="apaga o arquivo"),
            _msg(
                "assistant",
                tool_calls=[
                    {
                        "id": "tc-1",
                        "function": {
                            "name": "run_shell",
                            "arguments": '{"command": "rm x"}',
                        },
                    }
                ],
            ),
        ]
    )
    gate_req = SimpleNamespace(
        user_input_schema=None,
        tool_execution=SimpleNamespace(
            tool_call_id="tc-1",
            tool_name="run_shell",
            tool_args={"command": "rm x"},
        ),
        needs_confirmation=True,
    )
    paused_state.update(session_id="sess-1", run_id="run-1", requirements=[gate_req])
    res = client.get("/api/sessions/sess-1")
    assert res.status_code == 200
    messages = res.json()["messages"]
    assert messages[-1]["role"] == "agent"
    assert messages[-1]["blocks"][0]["type"] == "approval"
    assert messages[-1]["blocks"][0]["requests"][0]["tool_call_id"] == "tc-1"
    assert all(
        b["type"] != "tool_call_group" for m in messages for b in m["blocks"]
    )


def test_delete_session_success(client, fake_db):
    fake_db.delete_session = lambda sid: True
    res = client.delete("/api/sessions/sess-1")
    assert res.status_code == 204


def test_delete_session_not_found(client, fake_db):
    res = client.delete("/api/sessions/sess-fantasma")
    assert res.status_code == 404


def _run_data_metrics(tokens_in, tokens_out, reasoning=0, tools=0):
    run: dict = {
        "messages": [],
        "metrics": {
            "input_tokens": tokens_in,
            "output_tokens": tokens_out,
            "total_tokens": tokens_in + tokens_out,
            "reasoning_tokens": reasoning,
        },
    }
    if tools:
        run["tools"] = [{"tool_name": "ls"} for _ in range(tools)]
    return json.dumps(run)


def test_session_metrics_aggregates_runs(client, temp_sqlite):
    _seed(
        temp_sqlite,
        "s1",
        100,
        [
            (_run_data_metrics(100, 20, reasoning=5, tools=2), 150),
            (_run_data_metrics(50, 10, tools=1), 200),
        ],
    )
    res = client.get("/api/sessions/s1/metrics")
    assert res.status_code == 200
    assert res.json() == {
        "session_id": "s1",
        "tokens_in": 150,
        "tokens_out": 30,
        "total_tokens": 180,
        "thinking_tokens": 5,
        "tool_calls": 3,
        "runs": 2,
    }


def test_session_metrics_run_without_metrics_counts_zero(client, temp_sqlite):
    _seed(temp_sqlite, "s1", 100, [(_run_data("ola"), 150)])
    body = client.get("/api/sessions/s1/metrics").json()
    assert body["tokens_in"] == 0
    assert body["tool_calls"] == 0
    assert body["runs"] == 1


def test_session_metrics_404(client, temp_sqlite):
    assert client.get("/api/sessions/sess-fantasma/metrics").status_code == 404