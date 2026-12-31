"""Supervisor Agent: understands intent, selects agents, coordinates execution."""
import json
from typing import Any, Dict
from backend.models.llm_router import llm_router
from backend.workflows.state import AgentState


AGENT_METADATA = {
    "id": "supervisor",
    "name": "Supervisor Agent",
    "responsibility": "Understand user intent, select appropriate agents, coordinate execution, and combine results.",
}


async def run_supervisor(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    memories = state.get("retrieved_memories", [])
    mem_text = "\n".join(f"- {m.get('content')}" for m in memories[:5]) or "None"

    prompt = (
        "You are the Supervisor Agent in a multi-agent AI assistant.\n"
        f"User Goal: {goal}\n"
        f"Relevant Memories:\n{mem_text}\n\n"
        "Select which specialized agents are needed from: ['research', 'executor', 'tool_agent', 'memory_agent'].\n"
        "Return strict JSON: {\"intent\": \"...\", \"selected_agents\": [...], \"summary\": \"...\"}"
    )

    try:
        res = await llm_router.generate(
            messages=[{"role": "user", "content": prompt}],
            format_json=True,
        )
        parsed = json.loads(res["content"])
        model_used = f"{res['provider']}:{res['model']}"
    except Exception as exc:
        parsed = {
            "intent": "general_task",
            "selected_agents": ["research", "executor", "tool_agent"],
            "summary": f"Fallback selection due to LLM error: {exc}",
        }
        model_used = "fallback"

    models_used = dict(state.get("models_used", {}))
    models_used["supervisor"] = model_used
    agent_results = dict(state.get("agent_results", {}))
    agent_results["supervisor"] = parsed

    return {
        "intent": parsed.get("intent", state.get("intent", "general_task")),
        "selected_agents": parsed.get("selected_agents", ["executor"]),
        "agent_results": agent_results,
        "models_used": models_used,
        "current_status": "supervisor_completed",
        "step_count": state.get("step_count", 0) + 1,
    }
