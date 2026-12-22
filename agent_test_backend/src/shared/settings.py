"""Configurações globais da aplicação via pydantic-settings.

Valores são resolvidos com prioridade (da maior para a menor):
kwargs de init > variáveis de ambiente > arquivo .env > defaults dos campos.

O .env é lido diretamente pelo pydantic-settings (que usa python-dotenv por
baixo) — não é necessário `load_dotenv()` nem side effects no `os.environ`.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # OpenAI — usado quando OPENAI_API_KEY estiver definido
    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"

    # LMStudio — fallback local quando não há API key da OpenAI
    lmstudio_base_url: str | None = None
    lmstudio_model: str | None = None

    # Comportamento do chat — aceita true/false/1/0/yes/no/on/off
    chat_debug_mode: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
