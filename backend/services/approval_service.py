"""Human-in-the-loop approval service backed by Redis."""
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from backend.memory.redis_client import redis_manager


class ApprovalService:
    INDEX_KEY = "approvals:index"

    def _key(self, approval_id: str) -> str:
        return f"approvals:item:{approval_id}"

    async def create_request(self, action: str, details: Dict[str, Any], user_id: str = "default") -> Dict[str, Any]:
        client = redis_manager.get_client()
        approval_id = str(uuid.uuid4())
        record = {
            "id": approval_id,
            "user_id": user_id,
            "action": action,
            "details": details,
            "status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await client.set(self._key(approval_id), json.dumps(record))
        await client.sadd(self.INDEX_KEY, approval_id)
        return record

    async def list_requests(self, user_id: str = "default") -> List[Dict[str, Any]]:
        client = redis_manager.get_client()
        ids = await client.smembers(self.INDEX_KEY)
        items: List[Dict[str, Any]] = []
        for aid in ids:
            raw = await client.get(self._key(aid))
            if raw:
                item = json.loads(raw)
                if item.get("user_id") == user_id:
                    items.append(item)
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return items

    async def decide(self, approval_id: str, approved: bool) -> Optional[Dict[str, Any]]:
        client = redis_manager.get_client()
        raw = await client.get(self._key(approval_id))
        if not raw:
            return None
        item = json.loads(raw)
        item["status"] = "approved" if approved else "rejected"
        item["decided_at"] = datetime.now(timezone.utc).isoformat()
        await client.set(self._key(approval_id), json.dumps(item))
        return item


approval_service = ApprovalService()
