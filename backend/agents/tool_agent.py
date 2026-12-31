"""Tool Agent: discovers, validates, and executes permitted MCP tools."""
from typing import Any, Dict, List
from backend.tools.tool_registry import tool_registry
from backend.workflows.state import AgentState


AGENT_METADATA = {
    "id": "tool_agent",
    "name": "Tool Agent",
    "responsibility": "Discover available MCP tools, validate parameters, and execute permitted tool requests.",
}


async def run_tool_agent(state: AgentState) -> Dict[str, Any]:
    plan = state.get("execution_plan", [])
    tool_results: List[Dict[str, Any]] = list(state.get("tool_results", []))
    errors: List[str] = list(state.get("errors", []))
    approved = state.get("approval_status") == "approved"

    failed_ids = set()
    for step in plan:
        deps = step.get("depends_on") or []
        if any(d in failed_ids for d in deps):
            failed_ids.add(step.get("id"))
            continue
        tool_name = step.get("tool")
        if not tool_name or tool_name in {"null", "none", "optional_tool_name"}:
            continue
        tool_args = step.get("tool_args", {})
        try:
            res = await tool_registry.execute_tool(tool_name, tool_args, approved=approved)
            tool_results.append({"tool": tool_name, "args": tool_args, "result": res, "status": "success"})
        except PermissionError as pexc:
            failed_ids.add(step.get("id"))
            errors.append(str(pexc))
            tool_results.append({"tool": tool_name, "args": tool_args, "error": str(pexc), "status": "blocked"})
        except Exception as exc:
            failed_ids.add(step.get("id"))
            errors.append(f"Tool {tool_name} failed: {exc}")
            tool_results.append({"tool": tool_name, "args": tool_args, "error": str(exc), "status": "failed"})

    agent_results = dict(state.get("agent_results", {}))
    agent_results["tool_agent"] = {"executed": len(tool_results), "results": tool_results}

    return {
        "tool_results": tool_results,
        "errors": errors,
        "agent_results": agent_results,
        "current_status": "tools_executed",
        "step_count": state.get("step_count", 0) + 1,
    }
