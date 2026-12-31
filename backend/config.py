"""Application configuration loaded from environment variables."""
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Autonomous Multi-Agent AI Assistant"
    APP_ENV: str = "development"
    HOST: str = "127.0.0.1"
    PORT: int = 8000
    LOG_LEVEL: str = "INFO"

    API_SECRET_KEY: str = "dev-secret-key-change-in-production"
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    APPROVED_WORKSPACE_DIR: str = str(BASE_DIR / "workspace")

    # Ollama
    OLLAMA_BASE_URL: str = "http://127.0.0.1:11434"
    OLLAMA_DEFAULT_MODEL: str = "qwen2.5:3b"
    OLLAMA_EMBEDDING_MODEL: str = "nomic-embed-text"

    # Cloud LLM
    LLM_ROUTING_MODE: str = "local_only"  # local_only | cloud_only | automatic
    CLOUD_LLM_ENDPOINT: str = ""
    CLOUD_LLM_API_KEY: str = ""
    CLOUD_LLM_MODEL: str = ""
    ALLOW_CLOUD_PRIVATE_DATA: bool = False

    # Redis
    REDIS_HOST: str = "127.0.0.1"
    REDIS_PORT: int = 6379
    REDIS_DB: int = 0
    REDIS_PASSWORD: str = ""

    # Execution limits
    MAX_GRAPH_STEPS: int = 25
    MAX_AGENT_RETRIES: int = 2
    TOOL_TIMEOUT_SECONDS: int = 30
    SHORT_TERM_MEMORY_TTL: int = 3600

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def workspace_path(self) -> Path:
        path = Path(self.APPROVED_WORKSPACE_DIR).resolve()
        path.mkdir(parents=True, exist_ok=True)
        return path


settings = Settings()
