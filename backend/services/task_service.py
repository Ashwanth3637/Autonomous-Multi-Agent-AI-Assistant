"""Task management service backed by Redis."""
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from backend.memory.redis_client import redis_manager


class TaskService:
    INDEX_KEY = "tasks:index"

    def _task_key(self, task_id: str) -> str:
        return f"tasks:item:{task_id}"

    async def create_task(
        self,
        title: str,
        description: str = "",
        user_id: str = "default",
        status: str = "pending",
    ) -> Dict[str, Any]:
        client = redis_manager.get_client()
        task_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        record = {
            "id": task_id,
            "user_id": user_id,
            "title": title,
            "description": description,
            "status": status,
            "created_at": now,
            "updated_at": now,
            "result": None,
            "error": None,
        }
        await client.set(self._task_key(task_id), json.dumps(record))
        await client.sadd(self.INDEX_KEY, task_id)
        return record

    async def get_task(self, task_id: str) -> Optional[Dict[str, Any]]:
        client = redis_manager.get_client()
        raw = await client.get(self._task_key(task_id))
        return json.loads(raw) if raw else None

    async def list_tasks(self, user_id: str = "default") -> List[Dict[str, Any]]:
        client = redis_manager.get_client()
        ids = await client.smembers(self.INDEX_KEY)
        tasks: List[Dict[str, Any]] = []
        for tid in ids:
            raw = await client.get(self._task_key(tid))
            if raw:
                item = json.loads(raw)
                if item.get("user_id") == user_id:
                    tasks.append(item)
        tasks.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return tasks

    async def update_task(
        self,
        task_id: str,
        status: Optional[str] = None,
        result: Optional[Any] = None,
        error: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        task = await self.get_task(task_id)
        if not task:
            return None
        if status:
            task["status"] = status
        if result is not None:
            task["result"] = result
        if error is not None:
            task["error"] = error
        task["updated_at"] = datetime.now(timezone.utc).isoformat()
        client = redis_manager.get_client()
        await client.set(self._task_key(task_id), json.dumps(task))
        return task


task_service = TaskService()
