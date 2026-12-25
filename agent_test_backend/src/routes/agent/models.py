from pydantic import BaseModel, Field
from typing import Literal, Optional

from src.routes.business.models import (
    ApprovalRequestDTO,
    ToolCallDTO,
    UserInputFieldDTO,
)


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


# Eventos do stream SSE do /chat — contrato único do wire format ao vivo.
# ToolCallEvent/ApprovalEvent herdam DTOs de negócio: mesmo shape, uma fonte só.
class ThinkingEvent(BaseModel):
    type: Literal["thinking"] = "thinking"
    content: str


class ResponseEvent(BaseModel):
    type: Literal["response"] = "response"
    content: str


class ErrorEvent(BaseModel):
    type: Literal["error"] = "error"
    content: str


class ToolCallEvent(ToolCallDTO):
    type: Literal["tool_call"] = "tool_call"


class ApprovalEvent(ApprovalRequestDTO):
    type: Literal["approval"] = "approval"


class UserInputEvent(BaseModel):
    type: Literal["user_input"] = "user_input"
    fields: list[UserInputFieldDTO]


SSEEvent = (
    ThinkingEvent
    | ResponseEvent
    | ToolCallEvent
    | ErrorEvent
    | ApprovalEvent
    | UserInputEvent
)