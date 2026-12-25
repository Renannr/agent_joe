"""Global app settings.

The .env file is read by pydantic-settings itself — no load_dotenv() side effects.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"

    # Local fallback when no OpenAI API key is set
    lmstudio_base_url: str | None = None
    lmstudio_model: str | None = None

    chat_debug_mode: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()