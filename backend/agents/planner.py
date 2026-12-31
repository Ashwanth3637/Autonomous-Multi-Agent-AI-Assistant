"""Planner Agent: breaks complex goals into subtasks with dependencies and priorities."""
import json
from typing import Any, Dict, List
from backend.models.llm_router import llm_router
from backend.workflows.state import AgentState


AGENT_METADATA = {
    "id": "planner",
    "name": "Planner Agent",
    "responsibility": "Break complex goals into subtasks, identify dependencies, assign priorities, and replan on failure.",
}


async def run_planner(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    selected = state.get("selected_agents", [])
    errors = state.get("errors", [])
    retry_count = state.get("retry_count", 0)

    prompt = (
        "You are the Planner Agent.\n"
        f"User Goal: {goal}\n"
        f"Selected Agents: {selected}\n"
        f"Previous Errors (if replanning): {errors}\n\n"
        "Create a concise structured execution plan (2-5 steps).\n"
        "Available tools: calculate, write_file, read_file, search_files, get_current_datetime, generate_report, create_task, list_tasks, retrieve_memory (or null if no tool is needed).\n"
        "Return strict JSON: {\"steps\": [{\"id\": \"step_1\", \"title\": \"...\", \"agent\": \"research|executor|tool_agent|memory_agent\", \"priority\": 1, \"depends_on\": [], \"tool\": null, \"tool_args\": {}}]}"
    )

    try:
        res = await llm_router.generate(
            messages=[{"role": "user", "content": prompt}],
            format_json=True,
        )
        parsed = json.loads(res["content"])
        steps: List[Dict[str, Any]] = parsed.get("steps", [])
        allowed_tools = {
            "calculate", "write_file", "read_file", "search_files",
            "get_current_datetime", "generate_report", "create_task",
            "list_tasks", "retrieve_memory",
        }
        for s in steps:
            t = s.get("tool")
            if t and t not in allowed_tools:
                s["tool"] = None
                if s.get("agent") == "tool_agent":
                    s["agent"] = "executor"
        model_used = f"{res['provider']}:{res['model']}"
    except Exception:
        steps = [
            {
                "id": "step_1",
                "title": f"Execute goal: {goal[:60]}",
                "agent": "executor",
                "priority": 1,
                "depends_on": [],
            }
        ]
        model_used = "fallback"

    deps = {s.get("id", f"step_{i}"): s.get("depends_on", []) for i, s in enumerate(steps)}
    models_used = dict(state.get("models_used", {}))
    models_used["planner"] = model_used
    agent_results = dict(state.get("agent_results", {}))
    agent_results["planner"] = {"steps": steps}

    return {
        "execution_plan": steps,
        "task_dependencies": deps,
        "agent_results": agent_results,
        "models_used": models_used,
        "current_status": "planner_completed",
        "retry_count": retry_count + (1 if errors else 0),
        "step_count": state.get("step_count", 0) + 1,
    }
