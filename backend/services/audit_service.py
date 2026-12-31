"""Audit and activity logging service backed by Redis."""
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from backend.memory.redis_client import redis_manager


class AuditService:
    LOGS_KEY = "audit:logs"

    async def log(
        self,
        agent: str,
        action: str,
        status: str = "success",
        details: Optional[Dict[str, Any]] = None,
        error: Optional[str] = None,
    ) -> None:
        entry = {
            "agent": agent,
            "action": action,
            "status": status,
            "details": details or {},
            "error": error,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        try:
            client = redis_manager.get_client()
            await client.lpush(self.LOGS_KEY, json.dumps(entry))
            await client.ltrim(self.LOGS_KEY, 0, 499)
        except Exception:
            pass

    async def get_logs(self, limit: int = 100) -> List[Dict[str, Any]]:
        try:
            client = redis_manager.get_client()
            raw = await client.lrange(self.LOGS_KEY, 0, limit - 1)
            return [json.loads(r) for r in raw]
        except Exception:
            return []


audit_service = AuditService()
