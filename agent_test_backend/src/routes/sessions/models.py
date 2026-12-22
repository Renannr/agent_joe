from pydantic import BaseModel
from typing import Literal, Optional


class ToolCallDTO(BaseModel):
    tool_name: str
    arguments: Optional[dict] = None


class BlockDTO(BaseModel):
    type: Literal["thinking", "response", "tool_call_group"]
    content: Optional[str] = None
    tools: Optional[list[ToolCallDTO]] = None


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