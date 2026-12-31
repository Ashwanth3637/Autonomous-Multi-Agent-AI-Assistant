"""Redis client manager for short-term, long-term, task memory, and checkpoints."""
from typing import Any, Dict, Optional
import redis.asyncio as aioredis
from backend.config import settings


class RedisManager:
    def __init__(self):
        self._client: Optional[aioredis.Redis] = None

    def get_client(self) -> aioredis.Redis:
        if self._client is None:
            self._client = aioredis.Redis(
                host=settings.REDIS_HOST,
                port=settings.REDIS_PORT,
                db=settings.REDIS_DB,
                password=settings.REDIS_PASSWORD or None,
                decode_responses=True,
                socket_connect_timeout=3,
            )
        return self._client

    async def check_health(self) -> Dict[str, Any]:
        try:
            client = self.get_client()
            pong = await client.ping()
            info = await client.info("persistence")
            return {
                "connected": bool(pong),
                "host": settings.REDIS_HOST,
                "port": settings.REDIS_PORT,
                "aof_enabled": info.get("aof_enabled", 0) == 1,
            }
        except Exception as exc:
            return {
                "connected": False,
                "host": settings.REDIS_HOST,
                "port": settings.REDIS_PORT,
                "error": str(exc),
            }

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None


redis_manager = RedisManager()
