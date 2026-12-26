from src.ai_modules.agents.registry import AVAILABLE_AGENTS
from src.modules.agents.models import AgentSummary


def fetch_agents() -> list[AgentSummary]:
    return [
        AgentSummary(id=agent_id, name=name)
        for agent_id, name in AVAILABLE_AGENTS.items()
    ]