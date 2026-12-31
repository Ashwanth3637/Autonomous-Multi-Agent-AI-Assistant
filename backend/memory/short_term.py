"""Short-term memory stored in Redis with TTL."""
import json
from typing import Any, Dict, List, Optional
from backend.config import settings
from backend.memory.redis_client import redis_manager


class ShortTermMemory:
    def __init__(self, ttl: int = settings.SHORT_TERM_MEMORY_TTL):
        self.ttl = ttl

    def _conv_key(self, session_id: str) -> str:
        return f"stm:conv:{session_id}"

    def _ctx_key(self, session_id: str) -> str:
        return f"stm:ctx:{session_id}"

    def _tool_cache_key(self, tool_name: str, args_hash: str) -> str:
        return f"stm:tool:{tool_name}:{args_hash}"

    async def append_message(self, session_id: str, role: str, content: str) -> None:
        client = redis_manager.get_client()
        key = self._conv_key(session_id)
        entry = json.dumps({"role": role, "content": content})
        await client.rpush(key, entry)
        await client.expire(key, self.ttl)

    async def get_conversation(self, session_id: str, limit: int = 20) -> List[Dict[str, str]]:
        client = redis_manager.get_client()
        key = self._conv_key(session_id)
        raw = await client.lrange(key, -limit, -1)
        return [json.loads(item) for item in raw]

    async def clear_conversation(self, session_id: str) -> None:
        client = redis_manager.get_client()
        await client.delete(self._conv_key(session_id))
        await client.delete(self._ctx_key(session_id))

    async def set_context(self, session_id: str, data: Dict[str, Any]) -> None:
        client = redis_manager.get_client()
        await client.set(self._ctx_key(session_id), json.dumps(data), ex=self.ttl)

    async def get_context(self, session_id: str) -> Dict[str, Any]:
        client = redis_manager.get_client()
        raw = await client.get(self._ctx_key(session_id))
        return json.loads(raw) if raw else {}

    async def cache_tool_result(self, tool_name: str, args_hash: str, result: Any) -> None:
        client = redis_manager.get_client()
        await client.set(self._tool_cache_key(tool_name, args_hash), json.dumps(result), ex=300)

    async def get_cached_tool_result(self, tool_name: str, args_hash: str) -> Optional[Any]:
        client = redis_manager.get_client()
        raw = await client.get(self._tool_cache_key(tool_name, args_hash))
        return json.loads(raw) if raw else None


short_term_memory = ShortTermMemory()
