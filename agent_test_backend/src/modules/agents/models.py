from pydantic import BaseModel


class AgentSummary(BaseModel):
    id: str
    name: str