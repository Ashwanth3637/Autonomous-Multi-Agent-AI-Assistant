"""Research Agent: collects and analyzes information using authorized tools and memory."""
from typing import Any, Dict
from backend.models.llm_router import llm_router
from backend.workflows.state import AgentState


AGENT_METADATA = {
    "id": "research",
    "name": "Research Agent",
    "responsibility": "Collect information using authorized MCP tools, analyze it, and provide source references.",
}


async def run_research(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    memories = state.get("retrieved_memories", [])
    mem_summary = "\n".join(f"- [{m.get('category')}] {m.get('content')}" for m in memories[:5]) or "No prior memories."

    # Skip heavy LLM research call when no external search tool is needed
    if state.get("intent") in {"tool_assisted_task", "complex_task"}:
        agent_results = dict(state.get("agent_results", {}))
        agent_results["research"] = {"findings": mem_summary, "sources": ["redis_long_term_memory"]}
        return {
            "agent_results": agent_results,
            "current_status": "research_completed",
            "step_count": state.get("step_count", 0) + 1,
        }

    prompt = (
        "You are the Research Agent. Analyze the user's goal and available context.\n"
        f"Goal: {goal}\n"
        f"Retrieved Context:\n{mem_summary}\n\n"
        "Provide concise research findings and key facts needed to complete the goal."
    )

    try:
        res = await llm_router.generate(messages=[{"role": "user", "content": prompt}])
        content = res["content"]
        model_used = f"{res['provider']}:{res['model']}"
    except Exception as exc:
        content = f"Research fallback: {exc}"
        model_used = "fallback"

    models_used = dict(state.get("models_used", {}))
    models_used["research"] = model_used
    agent_results = dict(state.get("agent_results", {}))
    agent_results["research"] = {"findings": content, "sources": ["redis_long_term_memory"]}

    return {
        "agent_results": agent_results,
        "models_used": models_used,
        "current_status": "research_completed",
        "step_count": state.get("step_count", 0) + 1,
    }
