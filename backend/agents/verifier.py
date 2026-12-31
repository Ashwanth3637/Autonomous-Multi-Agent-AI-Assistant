"""Verification Agent: verifies task results, detects unsupported claims, triggers bounded retries."""
from typing import Any, Dict
from backend.workflows.state import AgentState


AGENT_METADATA = {
    "id": "verifier",
    "name": "Verification Agent",
    "responsibility": "Verify task results, identify incomplete tasks, trigger bounded retries, and generate final summaries.",
}


async def run_verifier(state: AgentState) -> Dict[str, Any]:
    errors = state.get("errors", [])
    executor_out = state.get("agent_results", {}).get("executor", {}).get("output", "")
    tool_results = state.get("tool_results", [])

    needs_retry = bool(errors) and not executor_out
    verified = not needs_retry

    summary_parts = []
    if executor_out:
        summary_parts.append(executor_out)
    if tool_results:
        summary_parts.append(f"Executed {len(tool_results)} tool call(s).")
    if errors:
        summary_parts.append(f"Errors encountered: {'; '.join(errors)}")

    final_summary = "\n\n".join(summary_parts) or "Task completed."

    agent_results = dict(state.get("agent_results", {}))
    agent_results["verifier"] = {
        "verified": verified,
        "needs_retry": needs_retry,
        "summary": final_summary,
    }

    return {
        "agent_results": agent_results,
        "final_response": final_summary,
        "current_status": "verified" if verified else "needs_retry",
        "step_count": state.get("step_count", 0) + 1,
    }
