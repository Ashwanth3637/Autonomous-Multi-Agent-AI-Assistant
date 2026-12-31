"""Conditional routing functions for the LangGraph workflow."""
from backend.config import settings
from backend.workflows.state import AgentState


def route_after_approval(state: AgentState) -> str:
    if state.get("cancelled"):
        return "final_response"
    if state.get("approval_status") == "rejected":
        return "final_response"
    if state.get("approval_status") == "pending":
        return "final_response"
    return "tool_execution"


def route_after_verifier(state: AgentState) -> str:
    if state.get("cancelled"):
        return "memory_update"
    step_count = state.get("step_count", 0)
    retry_count = state.get("retry_count", 0)
    if step_count >= settings.MAX_GRAPH_STEPS:
        return "memory_update"

    verdict = state.get("agent_results", {}).get("verifier", {})
    if verdict.get("needs_retry") and retry_count < settings.MAX_AGENT_RETRIES:
        return "planner"
    return "memory_update"
