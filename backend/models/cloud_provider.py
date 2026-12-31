"""Optional Cloud LLM provider using Python HTTP requests (httpx)."""
from typing import Any, Dict, List, Optional
import httpx
from backend.config import settings


class CloudLLMProvider:
    def __init__(
        self,
        endpoint: Optional[str] = None,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
    ):
        self.endpoint = (endpoint or settings.CLOUD_LLM_ENDPOINT).strip()
        self.api_key = (api_key or settings.CLOUD_LLM_API_KEY).strip()
        self.model = (model or settings.CLOUD_LLM_MODEL).strip()

    def is_configured(self) -> bool:
        return bool(self.endpoint and self.api_key and self.model)

    async def chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.2,
    ) -> Dict[str, Any]:
        if not self.is_configured():
            raise RuntimeError(
                "Cloud LLM is not configured. Provide CLOUD_LLM_ENDPOINT, CLOUD_LLM_API_KEY, and CLOUD_LLM_MODEL."
            )

        target_model = model or self.model
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": target_model,
            "messages": messages,
            "temperature": temperature,
        }

        target_url = self.endpoint.rstrip("/")
        if not target_url.endswith("/chat/completions"):
            target_url = f"{target_url}/chat/completions"

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(target_url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            # OpenAI-compatible response format
            choices = data.get("choices", [])
            content = ""
            if choices:
                content = choices[0].get("message", {}).get("content", "")
            elif "content" in data:
                content = data["content"]

            return {
                "content": content,
                "model": target_model,
                "provider": "cloud",
                "raw": data,
            }
