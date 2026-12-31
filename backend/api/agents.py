"""Agents metadata and status API."""
from fastapi import APIRouter, HTTPException
from backend.agents import supervisor, planner, research, executor, memory_agent, tool_agent, verifier
from backend.workflows.graph import LIVE_AGENT_STATES

router = APIRouter()

AGENTS = [
    supervisor.AGENT_METADATA,
    planner.AGENT_METADATA,
    research.AGENT_METADATA,
    executor.AGENT_METADATA,
    memory_agent.AGENT_METADATA,
    tool_agent.AGENT_METADATA,
    verifier.AGENT_METADATA,
]


@router.get("/agents")
async def list_agents():
    return {"agents": [{**a, "status": LIVE_AGENT_STATES.get(a["id"], "idle")} for a in AGENTS]}


@router.get("/agents/{agent_id}")
async def get_agent(agent_id: str):
    for a in AGENTS:
        if a["id"] == agent_id:
            return {**a, "status": LIVE_AGENT_STATES.get(a["id"], "idle")}
    raise HTTPException(status_code=404, detail="Agent not found")
