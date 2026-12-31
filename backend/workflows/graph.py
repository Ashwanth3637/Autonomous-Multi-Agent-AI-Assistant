"""LangGraph multi-agent workflow orchestration with smart conditional routing."""
import re
import time
from typing import Any, Dict
from langgraph.graph import StateGraph, END
from backend.workflows.state import AgentState
from backend.workflows.routing import route_after_verifier
from backend.agents.memory_agent import retrieve_memories_node, update_memories_node
from backend.agents.supervisor import run_supervisor
from backend.agents.planner import run_planner
from backend.agents.research import run_research
from backend.agents.executor import run_executor
from backend.agents.tool_agent import run_tool_agent
from backend.agents.verifier import run_verifier
from backend.tools.tool_registry import tool_registry
from backend.services.approval_service import approval_service
from backend.config import settings
from backend.api.websocket import ws_manager
from backend.services.audit_service import audit_service


LIVE_AGENT_STATES: Dict[str, str] = {}


def track_agent(agent_id: str, action: str, fn):
    async def _wrapped(state: AgentState) -> Dict[str, Any]:
        t0 = time.perf_counter()
        LIVE_AGENT_STATES[agent_id] = "running"
        await ws_manager.broadcast("agent_status", {"agent_id": agent_id, "status": "running", "task_id": state.get("task_id")})
        status = "completed"
        try:
            return await fn(state)
        except Exception as exc:
            status = "failed"
            raise exc
        finally:
            dur_ms = round((time.perf_counter() - t0) * 1000)
            LIVE_AGENT_STATES[agent_id] = "idle"
            await ws_manager.broadcast("agent_status", {"agent_id": agent_id, "status": "idle"})
            try:
                await audit_service.log(
                    agent=agent_id,
                    action=action,
                    status=status,
                    details={"task": state.get("user_goal", "")[:120], "duration_ms": dur_ms},
                )
            except Exception:
                pass
    return _wrapped


async def classify_intent_node(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "").strip()
    lower = goal.lower()

    if lower in {"hi", "hello", "hey", "vanakkam", "வணக்கம்", "good morning", "good afternoon", "good evening"} or lower.startswith(("hi ", "hello ", "hey ", "vanakkam ", "வணக்கம் ")):
        intent = "greeting"
    elif any(k in lower for k in ["delete ", "remove ", "azhi ", "அழி"]) and any(ext in lower for ext in [".txt", ".md", ".csv", "file"]):
        intent = "destructive_approval"
    elif any(k in lower for k in ["forget ", "delete my preference", "remove my preference", "delete memory"]):
        intent = "MEMORY_DELETE"
    elif any(k in lower for k in ["update my preference", "change my preferred", "update my preferred"]):
        intent = "MEMORY_UPDATE"
    elif any(k in lower for k in [
        "today's date", "current time", "current date", "date and time", "time is it",
        "day is it", "what is the date", "what is the time", "what day", "what month",
        "what year", "current month", "this month", "which month", "current year",
        "this year", "which year", "current week", "this week", "week number",
        "innaiku enna", "ipo time", "kilamai", "neram", "thethi", "yesterday",
        "tomorrow", "leap year", "days in this month", "remaining days",
    ]):
        intent = "deterministic_datetime"
    elif (
        lower.endswith("?")
        or lower.startswith(("what ", "what's ", "tell me ", "do you remember", "recall ", "retrieve "))
        or any(k in lower for k in ["enna", "என்ன", "theriyuma", "தெரியுமா"])
    ) and any(k in lower for k in ["my ", "en ", "என்", "prefer", "preference", "favourite", "favorite", "பிடித்த", "remember", "memory", "language"]):
        intent = "MEMORY_RETRIEVE"
    elif any(k in lower for k in ["remember that", "save preference", "nyabagam", "நினைவில்"]) or ("my preferred" in lower and " is " in lower):
        intent = "MEMORY_SAVE"
    elif re.search(r"\bcalculate\b", lower) or any(k in lower for k in ["perukku", "பெருக்கு", "koottu", "கூட்டு", "kazhi", "கழி", "vagu", "வகு"]) or re.search(r"\d+\s*[\+\-\*/]\s*\d+", lower):
        intent = "deterministic_calc"
    elif re.search(r"\bread\b", lower) and re.search(r"[a-zA-Z0-9_\-\.]+\.(?:txt|md|csv|json)", goal, re.IGNORECASE):
        intent = "deterministic_read_file"
    elif re.search(r"\b(?:create|write)\b", lower) and re.search(r"\bcontaining\b", lower) and re.search(r"[a-zA-Z0-9_\-\.]+\.(?:txt|md|csv|json)", goal, re.IGNORECASE):
        intent = "deterministic_write_file"
    elif any(k in lower for k in ["save it", "as a file", "as a report", ".md", ".csv", ".txt", "and save", "separate files"]):
        intent = "complex_task"
    else:
        intent = "lightweight_qa"

    return {
        "intent": intent,
        "current_status": "intent_classified",
        "step_count": state.get("step_count", 0) + 1,
    }


def route_after_memory(state: AgentState) -> str:
    intent = state.get("intent", "lightweight_qa")
    if intent == "greeting":
        return "final_response"
    if intent == "destructive_approval":
        return "approval_gate"
    if intent in {"MEMORY_SAVE", "MEMORY_UPDATE", "MEMORY_DELETE"}:
        return "memory_update"
    if intent == "MEMORY_RETRIEVE":
        return "memory_recall_response"
    if intent == "deterministic_datetime":
        return "deterministic_datetime"
    if intent == "deterministic_calc":
        return "deterministic_calc"
    if intent == "deterministic_read_file":
        return "deterministic_read_file"
    if intent == "deterministic_write_file":
        return "deterministic_write_file"
    if intent == "lightweight_qa":
        return "executor"
    return "supervisor"


async def approval_gate_node(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    req = await approval_service.create_request(
        action="delete_file",
        details={"goal": goal},
        user_id=state.get("user_id", "default"),
    )
    return {
        "approval_status": "pending",
        "pending_approval_id": req["id"],
        "current_status": "awaiting_approval",
        "final_response": f"Action requires human approval (Approval ID: {req['id']}). Please approve or reject in Tasks.",
        "step_count": state.get("step_count", 0) + 1,
    }


async def memory_recall_response_node(state: AgentState) -> Dict[str, Any]:
    memories = state.get("retrieved_memories", [])
    valid = [
        m for m in memories
        if not m.get("content", "").strip().endswith("?")
        and not m.get("content", "").strip().lower().startswith(("what ", "what's ", "tell me ", "do you remember "))
    ]
    if valid:
        from backend.memory.long_term import clean_memory_statement
        top = valid[0].get("content", "").strip()
        cleaned = clean_memory_statement(top)
        if cleaned.lower().startswith("my "):
            cleaned = "Your " + cleaned[3:]
        resp = cleaned
    else:
        resp = "I don't have that preference saved in long-term memory yet."
    return {
        "final_response": resp,
        "current_status": "completed",
        "step_count": state.get("step_count", 0) + 1,
    }


async def deterministic_datetime_node(state: AgentState) -> Dict[str, Any]:
    import calendar
    from datetime import datetime, timedelta
    goal_lower = state.get("user_goal", "").lower()
    tool_results = list(state.get("tool_results", []))
    errors = list(state.get("errors", []))
    try:
        res = await tool_registry.execute_tool("get_current_datetime", {})
        tool_results.append({"tool": "get_current_datetime", "args": {}, "result": res, "status": "success"})
        dt_str = res.get("local") or res.get("utc") or ""
        dt_obj = datetime.fromisoformat(dt_str) if dt_str else datetime.now()
        weekday = dt_obj.strftime("%A")
        month_name = dt_obj.strftime("%B")
        year_val = dt_obj.year
        week_num = dt_obj.isocalendar().week
        date_val = res.get("date", dt_obj.strftime("%Y-%m-%d"))
        time_val = res.get("time", dt_obj.strftime("%H:%M:%S"))

        if "yesterday" in goal_lower:
            y = dt_obj - timedelta(days=1)
            resp = f"Yesterday was {y.strftime('%A, %Y-%m-%d')}."
        elif "tomorrow" in goal_lower:
            t = dt_obj + timedelta(days=1)
            resp = f"Tomorrow is {t.strftime('%A, %Y-%m-%d')}."
        elif "leap year" in goal_lower:
            is_leap = calendar.isleap(year_val)
            resp = f"{year_val} is {'a leap year' if is_leap else 'not a leap year'}."
        elif "days in" in goal_lower or "remaining days" in goal_lower:
            days_in_m = calendar.monthrange(year_val, dt_obj.month)[1]
            rem_m = days_in_m - dt_obj.day
            resp = f"{month_name} {year_val} has {days_in_m} days ({rem_m} day(s) remaining)."
        else:
            resp = f"Today is {weekday}, {date_val} ({month_name} {year_val}, Week {week_num}) — {time_val} (Asia/Kolkata)."

        return {
            "tool_results": tool_results,
            "final_response": resp,
            "current_status": "completed",
            "step_count": state.get("step_count", 0) + 1,
        }
    except Exception as exc:
        err_msg = f"DATETIME_TOOL_ERROR: {exc}"
        tool_results.append({"tool": "get_current_datetime", "args": {}, "error": err_msg, "status": "failed"})
        return {
            "tool_results": tool_results,
            "errors": errors + [err_msg],
            "final_response": err_msg,
            "current_status": "failed",
            "step_count": state.get("step_count", 0) + 1,
        }


async def deterministic_calc_node(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    expr_text = (
        goal.lower()
        .replace("multiplied by", "*")
        .replace("times", "*")
        .replace("divided by", "/")
        .replace("plus", "+")
        .replace("minus", "-")
        .replace("perukku", "*")
        .replace("பெருக்கு", "*")
        .replace("koottu", "+")
        .replace("கூட்டு", "+")
        .replace("kazhi", "-")
        .replace("கழி", "-")
        .replace("vagu", "/")
        .replace("வகு", "/")
    )
    match = re.search(r"(\d+(?:\.\d+)?\s*[\+\-\*/]\s*\d+(?:\.\d+)?)", expr_text)
    tool_results = list(state.get("tool_results", []))
    errors = list(state.get("errors", []))
    final_parts = []

    if not match:
        return {"errors": errors + ["Could not parse mathematical expression."], "current_status": "failed"}

    expr = match.group(1)
    try:
        calc_res = await tool_registry.execute_tool("calculate", {"expression": expr})
        tool_results.append({"tool": "calculate", "args": {"expression": expr}, "result": calc_res, "status": "success"})
        val = calc_res.get("result")
        final_parts.append(f"Calculation result: {expr} = {val}")

        file_match = re.search(r"(?:as|to|in)\s+([a-zA-Z0-9_\-\.]+\.(?:txt|md|csv))", goal, re.IGNORECASE)
        if file_match:
            filename = file_match.group(1)
            write_res = await tool_registry.execute_tool(
                "write_file", {"path": filename, "content": f"{expr} = {val}\n"}
            )
            tool_results.append({"tool": "write_file", "args": {"path": filename}, "result": write_res, "status": "success"})
            # Verify file exists
            target = settings.workspace_path / filename
            if target.exists():
                final_parts.append(f"Saved and verified file: {filename}")
            else:
                errors.append(f"File {filename} was not found after write.")
    except Exception as exc:
        errors.append(str(exc))

    return {
        "tool_results": tool_results,
        "errors": errors,
        "final_response": "\n".join(final_parts) if final_parts else f"Failed: {'; '.join(errors)}",
        "current_status": "failed" if errors else "completed",
        "step_count": state.get("step_count", 0) + 1,
    }


async def deterministic_read_file_node(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    match = re.search(r"([a-zA-Z0-9_\-\.]+\.(?:txt|md|csv|json))", goal, re.IGNORECASE)
    tool_results = list(state.get("tool_results", []))
    errors = list(state.get("errors", []))
    if not match:
        return {
            "errors": errors + ["FILE_NOT_FOUND: No valid filename specified."],
            "final_response": "FILE_NOT_FOUND: No valid filename specified.",
            "current_status": "failed",
            "step_count": state.get("step_count", 0) + 1,
        }
    filename = match.group(1)
    try:
        res = await tool_registry.execute_tool("read_file", {"path": filename})
        tool_results.append({"tool": "read_file", "args": {"path": filename}, "result": res, "status": "success"})
        return {
            "tool_results": tool_results,
            "final_response": f"File `{filename}` ({res.get('size_bytes', 0)} bytes):\n\n{res.get('content', '')}",
            "current_status": "completed",
            "step_count": state.get("step_count", 0) + 1,
        }
    except Exception as exc:
        err_msg = f"FILE_NOT_FOUND: {exc}"
        tool_results.append({"tool": "read_file", "args": {"path": filename}, "error": err_msg, "status": "failed"})
        return {
            "tool_results": tool_results,
            "errors": errors + [err_msg],
            "final_response": err_msg,
            "current_status": "failed",
            "step_count": state.get("step_count", 0) + 1,
        }


async def deterministic_write_file_node(state: AgentState) -> Dict[str, Any]:
    goal = state.get("user_goal", "")
    f_match = re.search(r"([a-zA-Z0-9_\-\.]+\.(?:txt|md|csv|json))", goal, re.IGNORECASE)
    c_match = re.search(r"\bcontaining\s+(.+)$", goal, re.IGNORECASE)
    tool_results = list(state.get("tool_results", []))
    errors = list(state.get("errors", []))
    if not f_match or not c_match:
        return {"errors": errors + ["Could not parse filename or content."], "current_status": "failed"}
    filename = f_match.group(1)
    content = c_match.group(1).strip()
    try:
        res = await tool_registry.execute_tool("write_file", {"path": filename, "content": content})
        tool_results.append({"tool": "write_file", "args": {"path": filename}, "result": res, "status": "success"})
        target = settings.workspace_path / filename
        if target.exists():
            return {
                "tool_results": tool_results,
                "final_response": f"Created and verified file `{filename}` ({target.stat().st_size} bytes).",
                "current_status": "completed",
                "step_count": state.get("step_count", 0) + 1,
            }
        errors.append(f"File {filename} not found after write.")
    except Exception as exc:
        errors.append(str(exc))
    return {"tool_results": tool_results, "errors": errors, "final_response": "; ".join(errors), "current_status": "failed"}


async def final_response_node(state: AgentState) -> Dict[str, Any]:
    if state.get("cancelled"):
        return {"final_response": "Workflow was cancelled by the user.", "current_status": "cancelled"}
    if state.get("approval_status") == "rejected":
        return {"final_response": "Action was rejected by the user.", "current_status": "rejected"}
    if state.get("approval_status") == "pending":
        return {"current_status": "awaiting_approval"}
    if state.get("intent") == "greeting":
        return {"final_response": "Hello! How can I help you today?", "current_status": "completed"}
    if state.get("intent") == "MEMORY_SAVE":
        return {"final_response": "Preference saved in Redis long-term memory.", "current_status": "completed"}
    if state.get("intent") == "MEMORY_UPDATE":
        return {"final_response": "Preference updated in Redis long-term memory.", "current_status": "completed"}
    if state.get("intent") == "MEMORY_DELETE":
        return {"final_response": "Requested memory deleted from Redis.", "current_status": "completed"}
    if state.get("errors"):
        return {"final_response": state.get("final_response", "; ".join(state["errors"])), "current_status": "failed"}
    return {
        "final_response": state.get("final_response", "Completed."),
        "current_status": "completed",
    }


def build_workflow_graph():
    graph = StateGraph(AgentState)

    graph.add_node("intent_classification", classify_intent_node)
    graph.add_node("memory_retrieval", track_agent("memory_agent", "retrieve_memories", retrieve_memories_node))
    graph.add_node("approval_gate", approval_gate_node)
    graph.add_node("memory_recall_response", memory_recall_response_node)
    graph.add_node("deterministic_datetime", deterministic_datetime_node)
    graph.add_node("deterministic_calc", deterministic_calc_node)
    graph.add_node("deterministic_read_file", deterministic_read_file_node)
    graph.add_node("deterministic_write_file", deterministic_write_file_node)
    graph.add_node("supervisor", track_agent("supervisor", "orchestrate", run_supervisor))
    graph.add_node("planner", track_agent("planner", "plan_steps", run_planner))
    graph.add_node("research", track_agent("research", "gather_context", run_research))
    graph.add_node("executor", track_agent("executor", "execute_task", run_executor))
    graph.add_node("tool_execution", track_agent("tool_agent", "invoke_mcp_tool", run_tool_agent))
    graph.add_node("verifier", track_agent("verifier", "verify_output", run_verifier))
    graph.add_node("memory_update", track_agent("memory_agent", "update_memories", update_memories_node))
    graph.add_node("final_response", final_response_node)

    graph.set_entry_point("intent_classification")
    graph.add_edge("intent_classification", "memory_retrieval")
    graph.add_conditional_edges(
        "memory_retrieval",
        route_after_memory,
        {
            "final_response": "final_response",
            "approval_gate": "approval_gate",
            "memory_update": "memory_update",
            "memory_recall_response": "memory_recall_response",
            "deterministic_datetime": "deterministic_datetime",
            "deterministic_calc": "deterministic_calc",
            "deterministic_read_file": "deterministic_read_file",
            "deterministic_write_file": "deterministic_write_file",
            "executor": "executor",
            "supervisor": "supervisor",
        },
    )
    graph.add_edge("approval_gate", "final_response")
    graph.add_edge("memory_recall_response", "final_response")
    graph.add_edge("deterministic_datetime", "final_response")
    graph.add_edge("deterministic_calc", "memory_update")
    graph.add_edge("deterministic_read_file", "final_response")
    graph.add_edge("deterministic_write_file", "final_response")

    graph.add_edge("supervisor", "planner")
    graph.add_edge("planner", "research")
    graph.add_edge("research", "executor")
    graph.add_edge("executor", "tool_execution")
    graph.add_edge("tool_execution", "verifier")

    graph.add_conditional_edges(
        "verifier",
        route_after_verifier,
        {
            "planner": "planner",
            "memory_update": "memory_update",
        },
    )

    graph.add_edge("memory_update", "final_response")
    graph.add_edge("final_response", END)

    return graph.compile()


workflow_app = build_workflow_graph()
