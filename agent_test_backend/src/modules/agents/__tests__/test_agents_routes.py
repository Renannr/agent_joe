def test_list_agents(client):
    res = client.get("/api/agents")
    assert res.status_code == 200
    body = res.json()
    assert isinstance(body, list)
    assert all(set(item) == {"id", "name"} for item in body)
    assert any(item["id"] == "joe" for item in body)