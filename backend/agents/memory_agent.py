"""Memory Agent: retrieves and updates long-term memories in Redis."""
from typing import Any, Dict, List
from backend.memory.long_term import long_term_memory
from backend.workflows.state import AgentState


AGENT_METADATA = {
    "id": "memory_agent",
    "name": "Memory Agent",
    "responsibility": "Store approved user preferences, retrieve previous conversations, and search long-term context.",
}


async def retrieve_memories_node(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    user_id = state.get("user_id", "default")
    try:
        memories: List[Dict[str, Any]] = await long_term_memory.search_memories(query=goal, user_id=user_id, top_k=5)
    except Exception:
        memories = []

    return {
        "retrieved_memories": memories,
        "current_status": "memory_retrieved",
        "step_count": state.get("step_count", 0) + 1,
    }


async def update_memories_node(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "").strip()
    user_id = state.get("user_id", "default")
    intent = state.get("intent", "")

    # Never store questions or retrieval requests as memories
    if goal.endswith("?") or intent == "MEMORY_RETRIEVE":
        return {"current_status": "memory_skipped", "step_count": state.get("step_count", 0) + 1}

    try:
        if intent in {"MEMORY_SAVE", "MEMORY_UPDATE"}:
            await long_term_memory.add_memory(
                content=goal,
                category="preference",
                source="user_explicit",
                user_id=user_id,
            )
        elif state.get("final_response") and intent not in {"greeting", "deterministic_calc"}:
            summary = f"Goal: {goal[:120]} | Outcome: {state['final_response'][:200]}"
            await long_term_memory.add_memory(
                content=summary,
                category="task_summary",
                source="workflow",
                user_id=user_id,
            )
    except Exception:
        pass

    return {
        "current_status": "memory_updated",
        "step_count": state.get("step_count", 0) + 1,
    }
