"""LLM Router supporting local_only, cloud_only, and automatic modes."""
import json
import logging
from typing import Any, Dict, List, Optional
from backend.config import settings
from backend.models.ollama_provider import OllamaProvider
from backend.models.cloud_provider import CloudLLMProvider

logger = logging.getLogger(__name__)


class LLMRouter:
    def __init__(self):
        self.ollama = OllamaProvider()
        self.cloud = CloudLLMProvider()
        self.mode = settings.LLM_ROUTING_MODE
        self.performance_mode = "automatic"  # fast | advanced | automatic

    def update_config(
        self,
        mode: Optional[str] = None,
        performance_mode: Optional[str] = None,
        ollama_model: Optional[str] = None,
        cloud_endpoint: Optional[str] = None,
        cloud_api_key: Optional[str] = None,
        cloud_model: Optional[str] = None,
    ) -> None:
        if mode in {"local_only", "cloud_only", "automatic"}:
            self.mode = mode
        if performance_mode in {"fast", "advanced", "automatic"}:
            self.performance_mode = performance_mode
        if ollama_model:
            self.ollama.default_model = ollama_model
        if cloud_endpoint is not None:
            self.cloud.endpoint = cloud_endpoint.strip()
        if cloud_api_key is not None:
            self.cloud.api_key = cloud_api_key.strip()
        if cloud_model is not None:
            self.cloud.model = cloud_model.strip()

    async def generate(
        self,
        messages: List[Dict[str, str]],
        model_override: Optional[str] = None,
        temperature: float = 0.2,
        format_json: bool = False,
        contains_private_data: bool = False,
        allow_cloud: bool = False,
        complexity: str = "normal",
    ) -> Dict[str, Any]:
        """Route inference to Ollama or Cloud based on mode, privacy, and availability."""
        use_cloud = False

        if self.mode == "cloud_only":
            if contains_private_data and not (allow_cloud or settings.ALLOW_CLOUD_PRIVATE_DATA):
                raise PermissionError(
                    "Cloud-only mode blocked: private data cannot be sent to cloud without explicit permission."
                )
            use_cloud = True
        elif self.mode == "automatic":
            if (
                complexity == "high"
                and self.cloud.is_configured()
                and (not contains_private_data or allow_cloud or settings.ALLOW_CLOUD_PRIVATE_DATA)
            ):
                use_cloud = True

        if use_cloud:
            return await self.cloud.chat(messages=messages, model=model_override, temperature=temperature)

        # Local Ollama with bounded retry for structured JSON output
        last_error: Optional[Exception] = None
        for attempt in range(settings.MAX_AGENT_RETRIES + 1):
            try:
                result = await self.ollama.chat(
                    messages=messages,
                    model=model_override,
                    temperature=temperature,
                    format_json=format_json,
                )
                if format_json:
                    json.loads(result["content"])
                return result
            except Exception as exc:
                last_error = exc
                logger.warning("Ollama generation attempt %d failed: %s", attempt + 1, exc)

        raise RuntimeError(f"Local LLM failed after retries: {last_error}")


llm_router = LLMRouter()
