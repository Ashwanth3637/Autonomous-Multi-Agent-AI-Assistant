"""Tasks and approvals API endpoints."""
import asyncio
import re
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from backend.services.task_service import task_service
from backend.services.approval_service import approval_service
from backend.workflows.graph import workflow_app
from backend.api.websocket import ws_manager

router = APIRouter()
_RUNNING_TASK_IDS: set[str] = set()


async def _execute_task_bg(task_id: str, title: str, user_id: str) -> None:
    import time
    from pathlib import Path
    from backend.config import settings
    t0 = time.perf_counter()
    try:
        initial_state = {
            "session_id": f"task-{task_id}",
            "user_id": user_id,
            "user_goal": title,
            "conversation_history": [],
            "execution_plan": [],
            "selected_agents": [],
            "task_dependencies": {},
            "agent_results": {},
            "tool_results": [],
            "current_status": "starting",
            "errors": [],
            "approval_status": "not_required",
            "final_response": "",
            "step_count": 0,
            "retry_count": 0,
            "models_used": {},
            "cancelled": False,
        }
        final_state = await asyncio.wait_for(workflow_app.ainvoke(initial_state), timeout=180.0)
        duration_s = round(time.perf_counter() - t0, 3)

        generated_files = []
        for tr in final_state.get("tool_results", []):
            if tr.get("tool") in {"write_file", "generate_report"} and tr.get("status") == "success":
                res = tr.get("result") or {}
                fpath = Path(res.get("path", ""))
                if fpath.exists() and fpath.is_file() and str(fpath.resolve()).startswith(str(settings.workspace_path)):
                    generated_files.append({
                        "filename": fpath.name,
                        "size_bytes": fpath.stat().st_size,
                        "verified": True,
                    })

        status = final_state.get("current_status", "completed")
        if status not in {"completed", "failed", "awaiting_approval", "cancelled"}:
            status = "completed"
        await task_service.update_task(
            task_id,
            status=status,
            result={
                "text": final_state.get("final_response", ""),
                "duration_s": duration_s,
                "generated_files": generated_files,
            },
            error="; ".join(final_state.get("errors", [])) or None,
        )
        await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": status})
    except asyncio.TimeoutError:
        await task_service.update_task(task_id, status="failed", error="Task execution timed out after 180s.")
        await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": "failed", "error": "Task execution timed out after 180s."})
    except Exception as exc:
        await task_service.update_task(task_id, status="failed", error=str(exc))
        await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": "failed", "error": str(exc)})
    finally:
        _RUNNING_TASK_IDS.discard(task_id)


class CreateTaskRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    user_id: str = "default"


class ApprovalDecisionRequest(BaseModel):
    approved: bool


@router.get("/tasks")
async def list_tasks(user_id: str = "default"):
    try:
        tasks = await task_service.list_tasks(user_id=user_id)
        return {"tasks": tasks}
    except asyncio.TimeoutError:
        await task_service.update_task(task_id, status="failed", error="Task execution timed out after 180s.")
        await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": "failed", "error": "Task execution timed out after 180s."})
    except Exception as exc:
        return {"tasks": [], "error": str(exc)}


@router.post("/tasks")
async def create_task(req: CreateTaskRequest):
    task = await task_service.create_task(title=req.title, description=req.description, user_id=req.user_id)
    return {"task": task}


_DESTRUCTIVE_RE = re.compile(r"\b(delete|remove|erase|unlink|wipe|truncate|rm)\b", re.IGNORECASE)


@router.post("/tasks/{task_id}/start")
async def start_task(task_id: str):
    task = await task_service.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if task_id in _RUNNING_TASK_IDS or task.get("status") == "running":
        raise HTTPException(status_code=409, detail="Task is already running")
    title = task.get("title", "")
    user_id = task.get("user_id", "default")
    if _DESTRUCTIVE_RE.search(title):
        req = await approval_service.create_request(
            task_id=task_id,
            action="destructive_operation",
            details={"task": title},
            user_id=user_id,
        )
        updated = await task_service.update_task(task_id, status="awaiting_approval", approval_id=req["id"], error=None)
        await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": "awaiting_approval"})
        await ws_manager.broadcast("approval_required", req)
        return {"task": updated, "approval": req}
    updated = await task_service.update_task(task_id, status="running", error=None)
    _RUNNING_TASK_IDS.add(task_id)
    await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": "running"})
    asyncio.create_task(_execute_task_bg(task_id, title, user_id))
    return {"task": updated}


@router.post("/tasks/{task_id}/cancel")
async def cancel_task(task_id: str):
    task = await task_service.update_task(task_id, status="cancelled")
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"task": task}


@router.post("/tasks/{task_id}/retry")
async def retry_task(task_id: str):
    task = await task_service.update_task(task_id, status="pending", error=None)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"task": task}


@router.get("/approvals")
async def list_approvals(user_id: str = "default"):
    try:
        items = await approval_service.list_requests(user_id=user_id)
        return {"approvals": items}
    except asyncio.TimeoutError:
        await task_service.update_task(task_id, status="failed", error="Task execution timed out after 180s.")
        await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": "failed", "error": "Task execution timed out after 180s."})
    except Exception as exc:
        return {"approvals": [], "error": str(exc)}


@router.post("/approvals/{approval_id}")
async def decide_approval(approval_id: str, req: ApprovalDecisionRequest):
    item = await approval_service.decide(approval_id, approved=req.approved)
    if not item:
        raise HTTPException(status_code=404, detail="Approval request not found")
    if req.approved and item.get("action") == "delete_file":
        import re
        from backend.tools.permissions import tool_permissions
        goal = item.get("details", {}).get("goal", "")
        m = re.search(r"([a-zA-Z0-9_\-\.]+\.(?:txt|md|csv|json))", goal, re.IGNORECASE)
        if m:
            try:
                target = tool_permissions.resolve_safe_path(m.group(1))
                if target.exists() and target.is_file():
                    target.unlink()
            except Exception:
                pass
    return {"approval": item}


class ScheduleCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    frequency: str = "once"
    run_at_iso: str | None = None
    user_id: str = "default"


@router.get("/schedules")
async def list_schedules(user_id: str = "default"):
    from backend.services.scheduler_service import scheduler_service
    try:
        return {"schedules": await scheduler_service.list_schedules(user_id=user_id)}
    except asyncio.TimeoutError:
        await task_service.update_task(task_id, status="failed", error="Task execution timed out after 180s.")
        await ws_manager.broadcast("task_updated", {"task_id": task_id, "status": "failed", "error": "Task execution timed out after 180s."})
    except Exception as exc:
        return {"schedules": [], "error": str(exc)}


@router.post("/schedules")
async def create_schedule(req: ScheduleCreateRequest):
    from backend.services.scheduler_service import scheduler_service
    sched = await scheduler_service.create_schedule(
        title=req.title, frequency=req.frequency, run_at_iso=req.run_at_iso, user_id=req.user_id
    )
    return {"schedule": sched}


@router.post("/schedules/{schedule_id}/{action}")
async def update_schedule(schedule_id: str, action: str):
    from backend.services.scheduler_service import scheduler_service
    mapping = {"pause": "paused", "resume": "scheduled", "cancel": "cancelled"}
    if action not in mapping:
        raise HTTPException(status_code=400, detail="Invalid schedule action")
    item = await scheduler_service.update_status(schedule_id, mapping[action])
    if not item:
        raise HTTPException(status_code=404, detail="Schedule not found")
    return {"schedule": item}
