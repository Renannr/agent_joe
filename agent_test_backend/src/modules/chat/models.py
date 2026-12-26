from pydantic import BaseModel, Field
from typing import Literal, Optional

from src.modules.shared.models import (
    ApprovalRequestDTO,
    ToolCallDTO,
    UserInputFieldDTO,
)


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    # When true, gated tool calls are confirmed server-side within the same
    # SSE stream instead of pausing for manual approval (capped, see routes).
    auto_approve: bool = False


class ApprovalDecision(BaseModel):
    tool_call_id: str
    decision: Literal["approve", "reject"]


class ContinueRequest(BaseModel):
    session_id: str
    field_values: dict[str, str] = Field(default_factory=dict)
    decisions: list[ApprovalDecision] = Field(default_factory=list)


# Events of the /chat SSE stream — the live wire-format contract.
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