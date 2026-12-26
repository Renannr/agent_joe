"""Metadata registry of available agents (id -> display name).

Single source of truth for GET /api/agents — add an entry here whenever a
new agent factory lands under src/agents/.
"""

AVAILABLE_AGENTS: dict[str, str] = {"joe": "Joe"}