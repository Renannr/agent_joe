from pydantic import BaseModel
from typing import Literal, Optional


class ToolCallDTO(BaseModel):
    tool_name: str
    arguments: Optional[dict] = None


class ApprovalRequestDTO(BaseModel):
    tool_call_id: str
    tool_name: str
    arguments: Optional[dict] = None


class UserInputFieldDTO(BaseModel):
    field_name: str
    field_description: str
    field_type: str = "str"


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