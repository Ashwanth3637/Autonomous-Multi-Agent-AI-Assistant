"""Models and Settings API endpoints."""
from typing import Optional
from fastapi import APIRouter
from pydantic import BaseModel
from backend.models.llm_router import llm_router
from backend.config import settings

router = APIRouter()


class SettingsUpdateRequest(BaseModel):
    routing_mode: Optional[str] = None
    performance_mode: Optional[str] = None
    ollama_model: Optional[str] = None
    cloud_endpoint: Optional[str] = None
    cloud_api_key: Optional[str] = None
    cloud_model: Optional[str] = None


@router.get("/models")
async def list_models():
    ollama_health = await llm_router.ollama.check_health()
    return {
        "routing_mode": llm_router.mode,
        "default_ollama_model": llm_router.ollama.default_model,
        "ollama_connected": ollama_health.get("connected", False),
        "ollama_models": ollama_health.get("models", []),
        "cloud_configured": llm_router.cloud.is_configured(),
        "cloud_model": llm_router.cloud.model,
    }


@router.get("/settings")
async def get_settings():
    return {
        "routing_mode": llm_router.mode,
        "performance_mode": llm_router.performance_mode,
        "ollama_model": llm_router.ollama.default_model,
        "ollama_base_url": llm_router.ollama.base_url,
        "cloud_configured": llm_router.cloud.is_configured(),
        "cloud_endpoint": llm_router.cloud.endpoint,
        "cloud_model": llm_router.cloud.model,
        "max_graph_steps": settings.MAX_GRAPH_STEPS,
        "max_agent_retries": settings.MAX_AGENT_RETRIES,
        "tool_timeout_seconds": settings.TOOL_TIMEOUT_SECONDS,
        "short_term_memory_ttl": settings.SHORT_TERM_MEMORY_TTL,
    }


@router.put("/settings")
async def update_settings(req: SettingsUpdateRequest):
    llm_router.update_config(
        mode=req.routing_mode,
        performance_mode=req.performance_mode,
        ollama_model=req.ollama_model,
        cloud_endpoint=req.cloud_endpoint,
        cloud_api_key=req.cloud_api_key,
        cloud_model=req.cloud_model,
    )
    return await get_settings()
