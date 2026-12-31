"""Redis client manager for short-term, long-term, task memory, and checkpoints."""
import os
from typing import Any, Dict, Optional
from urllib.parse import urlparse
import redis.asyncio as aioredis
from backend.config import settings


def _get_redis_url() -> Optional[str]:
    url = os.getenv("REDIS_URL") or getattr(settings, "REDIS_URL", None)
    return url.strip() if isinstance(url, str) and url.strip() else None


class RedisManager:
    def __init__(self):
        self._client: Optional[aioredis.Redis] = None

    def get_client(self) -> aioredis.Redis:
        if self._client is None:
            redis_url = _get_redis_url()
            if redis_url:
                self._client = aioredis.from_url(
                    redis_url,
                    decode_responses=True,
                    socket_connect_timeout=5,
                )
            else:
                self._client = aioredis.Redis(
                    host=settings.REDIS_HOST,
                    port=settings.REDIS_PORT,
                    db=settings.REDIS_DB,
                    password=settings.REDIS_PASSWORD or None,
                    decode_responses=True,
                    socket_connect_timeout=3,
                )
        return self._client

    def _endpoint_info(self) -> Dict[str, Any]:
        redis_url = _get_redis_url()
        if redis_url:
            parsed = urlparse(redis_url)
            return {"host": parsed.hostname or "remote", "port": parsed.port or 6379}
        return {"host": settings.REDIS_HOST, "port": settings.REDIS_PORT}

    async def check_health(self) -> Dict[str, Any]:
        ep = self._endpoint_info()
        try:
            client = self.get_client()
            pong = await client.ping()
            info = await client.info("persistence")
            return {
                "connected": bool(pong),
                "host": ep["host"],
                "port": ep["port"],
                "aof_enabled": info.get("aof_enabled", 0) == 1,
            }
        except Exception as exc:
            return {
                "connected": False,
                "host": ep["host"],
                "port": ep["port"],
                "error": str(exc),
            }

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None


redis_manager = RedisManager()
