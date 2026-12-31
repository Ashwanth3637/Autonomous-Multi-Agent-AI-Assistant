"""Chat and workflow execution API endpoints."""
import json
import time
import uuid
from typing import Any, Dict
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from backend.workflows.graph import workflow_app, classify_intent_node
from backend.models.llm_router import llm_router
from backend.models.personality import DODO_PERSONALITY_PROMPT
from backend.memory.short_term import short_term_memory
from backend.services.audit_service import audit_service
from backend.api.websocket import ws_manager

router = APIRouter()

# Track active workflows for cancellation
ACTIVE_WORKFLOWS: Dict[str, Dict[str, Any]] = {}


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=8000)
    session_id: str = "default"
    user_id: str = "default"
    model: str | None = None
    language: str = "en-IN"


@router.post("/chat")
async def chat(req: ChatRequest):
    workflow_id = str(uuid.uuid4())
    ACTIVE_WORKFLOWS[workflow_id] = {"status": "running", "cancelled": False, "goal": req.message}

    try:
        await short_term_memory.append_message(req.session_id, "user", req.message)
        history = await short_term_memory.get_conversation(req.session_id)
    except Exception:
        history = [{"role": "user", "content": req.message}]

    await ws_manager.broadcast("workflow_started", {"workflow_id": workflow_id, "goal": req.message})

    initial_state = {
        "session_id": req.session_id,
        "user_id": req.user_id,
        "user_goal": req.message,
        "conversation_history": history,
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

    try:
        final_state = await workflow_app.ainvoke(initial_state)
        response_text = final_state.get("final_response", "")
        try:
            await short_term_memory.append_message(req.session_id, "assistant", response_text)
        except Exception:
            pass

        ACTIVE_WORKFLOWS[workflow_id] = {
            "status": final_state.get("current_status", "completed"),
            "cancelled": False,
            "goal": req.message,
            "state": final_state,
        }
        await audit_service.log(
            agent="workflow",
            action="execute_chat",
            status="success",
            details={"workflow_id": workflow_id, "models_used": final_state.get("models_used", {})},
        )
        await ws_manager.broadcast(
            "workflow_completed",
            {
                "workflow_id": workflow_id,
                "status": final_state.get("current_status"),
                "models_used": final_state.get("models_used", {}),
                "execution_plan": final_state.get("execution_plan", []),
            },
        )
        generated_files = []
        from pathlib import Path
        from backend.config import settings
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

        return {
            "workflow_id": workflow_id,
            "response": response_text,
            "status": final_state.get("current_status"),
            "execution_plan": final_state.get("execution_plan", []),
            "models_used": final_state.get("models_used", {}),
            "tool_results": final_state.get("tool_results", []),
            "generated_files": generated_files,
            "errors": final_state.get("errors", []),
        }
    except Exception as exc:
        ACTIVE_WORKFLOWS[workflow_id] = {"status": "failed", "error": str(exc)}
        await audit_service.log(agent="workflow", action="execute_chat", status="failed", error=str(exc))
        await ws_manager.broadcast("workflow_error", {"workflow_id": workflow_id, "error": str(exc)})
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/chat/stream")
async def chat_stream(req: ChatRequest):
    t0 = time.perf_counter()
    intent_res = await classify_intent_node({"user_goal": req.message, "step_count": 0})
    intent = intent_res.get("intent", "lightweight_qa")

    async def event_gen():
        yield json.dumps({"type": "status", "agent": intent, "message": f"Routing: {intent}"}) + "\n"
        if intent == "greeting":
            chunk = "Hey! I'm DoDo AI. How can I help you today?"
            ttft = round(time.perf_counter() - t0, 3)
            yield json.dumps({"type": "token", "content": chunk}) + "\n"
            yield json.dumps({"type": "done", "status": "completed", "ttft_s": ttft, "elapsed_s": ttft, "routing_mode": llm_router.mode, "models_used": {}}) + "\n"
            return

        if intent == "lightweight_qa" and llm_router.mode == "local_only":
            full_text = []
            ttft = None
            lang_hint = ""
            if req.language == "auto":
                lang_hint = " Detect the user's language and reply naturally in that same language."
            elif req.language == "ta-IN":
                lang_hint = " Respond in natural, friendly Tamil."
            elif req.language == "tanglish":
                lang_hint = " Understand Tamil-English mixed (Tanglish) input and respond naturally."
            elif req.language != "en-IN":
                lang_hint = f" Respond naturally in language {req.language}."

            msgs = [
                {"role": "system", "content": DODO_PERSONALITY_PROMPT + lang_hint},
                {"role": "user", "content": req.message},
            ]
            try:
                async for chunk in llm_router.ollama.chat_stream(
                    messages=msgs,
                    model=req.model,
                ):
                    if ttft is None:
                        ttft = round(time.perf_counter() - t0, 3)
                    full_text.append(chunk)
                    yield json.dumps({"type": "token", "content": chunk}) + "\n"
                elapsed = round(time.perf_counter() - t0, 3)
                yield json.dumps({"type": "done", "status": "completed", "ttft_s": ttft or elapsed, "elapsed_s": elapsed, "routing_mode": llm_router.mode, "models_used": {"executor": f"ollama:{llm_router.ollama.default_model}"}}) + "\n"
            except Exception as exc:
                yield json.dumps({"type": "error", "error": str(exc)}) + "\n"
            return

        # Non-streaming paths (greeting, calc, memory, complex_task)
        res = await chat(req)
        yield json.dumps({"type": "token", "content": res["response"]}) + "\n"
        elapsed = round(time.perf_counter() - t0, 3)
        yield json.dumps({"type": "done", "status": res["status"], "elapsed_s": elapsed, "routing_mode": llm_router.mode, "models_used": res.get("models_used", {}), "generated_files": res.get("generated_files", [])}) + "\n"

    return StreamingResponse(event_gen(), media_type="application/x-ndjson")


@router.get("/sessions")
async def get_sessions():
    return {"sessions": ["default"]}


@router.get("/workflows")
async def list_workflows():
    return {"workflows": [{"id": k, "status": v.get("status"), "goal": v.get("goal")} for k, v in ACTIVE_WORKFLOWS.items()]}


@router.get("/workflows/{workflow_id}")
async def get_workflow(workflow_id: str):
    wf = ACTIVE_WORKFLOWS.get(workflow_id)
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return {"id": workflow_id, **wf}
