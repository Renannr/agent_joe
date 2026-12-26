from fastapi import APIRouter

from src.modules.agents.models import AgentSummary
from src.modules.agents.services import fetch_agents

agents_router = APIRouter()


@agents_router.get("/agents", response_model=list[AgentSummary])
def list_agents() -> list[AgentSummary]:
    return fetch_agents()