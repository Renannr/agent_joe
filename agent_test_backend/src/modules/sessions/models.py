from pydantic import BaseModel
from typing import Literal, Optional

from src.modules.shared.models import (
    ApprovalRequestDTO,
    ToolCallDTO,
    UserInputFieldDTO,
)


class BlockDTO(BaseModel):
    type: Literal[
        "thinking", "response", "tool_call_group", "approval", "user_input"
    ]
    content: Optional[str] = None
    tools: Optional[list[ToolCallDTO]] = None
    requests: Optional[list[ApprovalRequestDTO]] = None
    fields: Optional[list[UserInputFieldDTO]] = None
    answered: Optional[bool] = None


class MessageDTO(BaseModel):
    role: Literal["user", "agent"]
    blocks: list[BlockDTO]
    created_at: Optional[int] = None


class SessionHistoryResponse(BaseModel):
    session_id: str
    messages: list[MessageDTO]


class SessionSummary(BaseModel):
    session_id: str
    name: str
    preview: str
    created_at: int
    last_activity: int
    run_count: int


class SessionListResponse(BaseModel):
    sessions: list[SessionSummary]
    total: int


class SessionMetricsResponse(BaseModel):
    session_id: str
    tokens_in: int
    tokens_out: int
    total_tokens: int
    thinking_tokens: int
    tool_calls: int
    runs: int