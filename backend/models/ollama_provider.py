"""Ollama local LLM and embedding provider."""
import logging
import os
from typing import Any, Dict, List, Optional
import httpx
from backend.config import settings

logger = logging.getLogger(__name__)


class OllamaProvider:
    def __init__(self, base_url: Optional[str] = None, default_model: Optional[str] = None):
        self.base_url = (base_url or os.getenv("OLLAMA_BASE_URL") or settings.OLLAMA_BASE_URL).rstrip("/")
        self.default_model = default_model or os.getenv("OLLAMA_DEFAULT_MODEL") or settings.OLLAMA_DEFAULT_MODEL
        self.embedding_model = settings.OLLAMA_EMBEDDING_MODEL

    def _headers(self) -> Dict[str, str]:
        api_key = os.getenv("OLLAMA_API_KEY", "").strip()
        return {"Authorization": f"Bearer {api_key}"} if api_key else {}

    async def check_health(self) -> Dict[str, Any]:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags", headers=self._headers())
                resp.raise_for_status()
                data = resp.json()
                models = [m.get("name") for m in data.get("models", [])]
                return {"connected": True, "models": models, "base_url": self.base_url}
        except Exception as exc:
            return {"connected": False, "models": [], "base_url": self.base_url, "error": str(exc)}

    async def list_models(self) -> List[str]:
        health = await self.check_health()
        return health.get("models", [])

    async def chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.2,
        format_json: bool = False,
    ) -> Dict[str, Any]:
        target_model = model or self.default_model
        payload: Dict[str, Any] = {
            "model": target_model,
            "messages": messages,
            "stream": False,
            "keep_alive": "10m",
            "options": {"temperature": temperature, "num_predict": 350, "num_ctx": 2048},
        }
        if format_json:
            payload["format"] = "json"

        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(f"{self.base_url}/api/chat", json=payload, headers=self._headers())
            resp.raise_for_status()
            data = resp.json()
            content = data.get("message", {}).get("content", "")
            return {
                "content": content,
                "model": target_model,
                "provider": "ollama",
                "raw": data,
            }

    async def embed(self, text: str, model: Optional[str] = None) -> List[float]:
        target_model = model or self.embedding_model
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.post(
                f"{self.base_url}/api/embeddings",
                json={"model": target_model, "prompt": text},
                headers=self._headers(),
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get("embedding", [])

    async def chat_stream(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.2,
    ):
        """Yield text chunks progressively from Ollama /api/chat."""
        import json as _json
        target_model = model or self.default_model
        payload: Dict[str, Any] = {
            "model": target_model,
            "messages": messages,
            "stream": True,
            "keep_alive": "10m",
            "options": {"temperature": temperature, "num_predict": 512, "num_ctx": 2048},
        }
        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream("POST", f"{self.base_url}/api/chat", json=payload, headers=self._headers()) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    data = _json.loads(line)
                    chunk = data.get("message", {}).get("content", "")
                    if chunk:
                        yield chunk
                    if data.get("done"):
                        break
