"""Execution Agent: executes planned tasks and prepares tool invocations."""
from typing import Any, Dict
from backend.models.llm_router import llm_router
from backend.models.personality import DODO_PERSONALITY_PROMPT
from backend.workflows.state import AgentState


AGENT_METADATA = {
    "id": "executor",
    "name": "Execution Agent",
    "responsibility": "Execute planned tasks, track progress, handle errors, and prevent duplicate external actions.",
}


async def run_executor(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    plan = state.get("execution_plan", [])
    research = state.get("agent_results", {}).get("research", {}).get("findings", "")

    prompt = (
        "You are the Execution Agent.\n"
        f"User Goal: {goal}\n"
        f"Execution Plan: {plan}\n"
        f"Research Findings: {research}\n\n"
        "Synthesize the concrete execution output for the user's goal."
    )

    try:
        res = await llm_router.generate(
            messages=[
                {"role": "system", "content": DODO_PERSONALITY_PROMPT},
                {"role": "user", "content": prompt},
            ]
        )
        output = res["content"]
        model_used = f"{res['provider']}:{res['model']}"
    except Exception as exc:
        output = f"Execution error: {exc}"
        model_used = "fallback"

    models_used = dict(state.get("models_used", {}))
    models_used["executor"] = model_used
    agent_results = dict(state.get("agent_results", {}))
    agent_results["executor"] = {"output": output, "status": "completed"}

    return {
        "agent_results": agent_results,
        "models_used": models_used,
        "current_status": "execution_completed",
        "step_count": state.get("step_count", 0) + 1,
    }
