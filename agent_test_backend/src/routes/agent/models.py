from pydantic import BaseModel, Field
from typing import Literal, Optional

class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None


class ApprovalDecision(BaseModel):
    """Decisão do usuário sobre um comando pausado para aprovação."""

    tool_call_id: str
    decision: Literal["approve", "reject"]


class ContinueRequest(BaseModel):
    session_id: str
    field_values: dict[str, str] = Field(default_factory=dict)
    decisions: list[ApprovalDecision] = Field(default_factory=list)
