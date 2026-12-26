from pydantic import BaseModel
from typing import Optional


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