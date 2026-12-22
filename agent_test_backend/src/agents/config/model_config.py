from agno.models.openai import OpenAIChat
from agno.models.lmstudio import LMStudio

from src.shared.settings import get_settings

settings = get_settings()

if settings.openai_api_key:
    model = OpenAIChat(id=settings.openai_model, api_key=settings.openai_api_key)
else:
    model = LMStudio(
        id=settings.lmstudio_model,
        base_url=settings.lmstudio_base_url,
        reasoning_effort="medium",
    )


def get_model() -> OpenAIChat | LMStudio:
    return model
