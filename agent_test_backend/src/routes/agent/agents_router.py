from fastapi import APIRouter

from src.agents.registry import AVAILABLE_AGENTS
from src.routes.agent.models import AgentSummary

agents_router = APIRouter()


@agents_router.get("/agents", response_model=list[AgentSummary])
def list_agents() -> list[AgentSummary]:
    return [
        AgentSummary(id=agent_id, name=name)
        for agent_id, name in AVAILABLE_AGENTS.items()
    ]