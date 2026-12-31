"""Persistent Redis-backed task scheduler (default timezone: Asia/Kolkata)."""
import asyncio
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo
from backend.memory.redis_client import redis_manager

try:
    DEFAULT_TZ = ZoneInfo("Asia/Kolkata")
except Exception:
    DEFAULT_TZ = timezone(timedelta(hours=5, minutes=30), "Asia/Kolkata")


class SchedulerService:
    INDEX_KEY = "schedules:index"

    def _key(self, schedule_id: str) -> str:
        return f"schedules:item:{schedule_id}"

    async def create_schedule(
        self,
        title: str,
        frequency: str = "once",  # once | daily | weekly | monthly
        run_at_iso: Optional[str] = None,
        user_id: str = "default",
    ) -> Dict[str, Any]:
        client = redis_manager.get_client()
        sid = str(uuid.uuid4())
        now = datetime.now(DEFAULT_TZ)
        next_run = run_at_iso or (now + timedelta(minutes=5)).isoformat()
        record = {
            "id": sid,
            "user_id": user_id,
            "title": title,
            "frequency": frequency,
            "timezone": "Asia/Kolkata",
            "next_run_at": next_run,
            "last_run_at": None,
            "status": "scheduled",  # scheduled | paused | completed | cancelled
            "created_at": now.isoformat(),
        }
        await client.set(self._key(sid), json.dumps(record))
        await client.sadd(self.INDEX_KEY, sid)
        return record

    async def list_schedules(self, user_id: str = "default") -> List[Dict[str, Any]]:
        client = redis_manager.get_client()
        ids = await client.smembers(self.INDEX_KEY)
        items: List[Dict[str, Any]] = []
        for sid in ids:
            raw = await client.get(self._key(sid))
            if raw:
                item = json.loads(raw)
                if item.get("user_id") == user_id:
                    items.append(item)
        items.sort(key=lambda x: x.get("next_run_at", ""))
        return items

    async def update_status(self, schedule_id: str, status: str) -> Optional[Dict[str, Any]]:
        client = redis_manager.get_client()
        raw = await client.get(self._key(schedule_id))
        if not raw:
            return None
        item = json.loads(raw)
        item["status"] = status
        await client.set(self._key(schedule_id), json.dumps(item))
        return item

    async def run_due_schedules(self) -> None:
        from backend.services.task_service import task_service
        from backend.api.tasks import start_task
        now = datetime.now(DEFAULT_TZ)
        try:
            schedules = await self.list_schedules()
        except Exception:
            return
        for s in schedules:
            if s.get("status") != "scheduled":
                continue
            try:
                due = datetime.fromisoformat(s["next_run_at"])
                if due.tzinfo is None:
                    due = due.replace(tzinfo=DEFAULT_TZ)
                if now >= due:
                    task = await task_service.create_task(title=s["title"], user_id=s.get("user_id", "default"))
                    await start_task(task["id"])
                    s["last_run_at"] = now.isoformat()
                    freq = s.get("frequency", "once")
                    if freq == "daily":
                        s["next_run_at"] = (due + timedelta(days=1)).isoformat()
                    elif freq == "weekly":
                        s["next_run_at"] = (due + timedelta(weeks=1)).isoformat()
                    elif freq == "monthly":
                        s["next_run_at"] = (due + timedelta(days=30)).isoformat()
                    else:
                        s["status"] = "completed"
                    client = redis_manager.get_client()
                    await client.set(self._key(s["id"]), json.dumps(s))
            except Exception:
                continue


scheduler_service = SchedulerService()
