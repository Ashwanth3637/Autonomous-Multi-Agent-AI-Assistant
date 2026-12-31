"""Shared LangGraph state definition."""
from typing import Any, Dict, List, Optional, TypedDict


class AgentState(TypedDict, total=False):
    session_id: str
    user_id: str
    user_goal: str
    intent: str
    conversation_history: List[Dict[str, str]]
    retrieved_memories: List[Dict[str, Any]]
    execution_plan: List[Dict[str, Any]]
    selected_agents: List[str]
    task_dependencies: Dict[str, List[str]]
    agent_results: Dict[str, Any]
    tool_results: List[Dict[str, Any]]
    current_status: str
    errors: List[str]
    approval_status: str  # "not_required" | "pending" | "approved" | "rejected"
    pending_approval_id: Optional[str]
    final_response: str
    step_count: int
    retry_count: int
    models_used: Dict[str, str]
    cancelled: bool
