"""Tool registry combining MCP server tools, Redis-backed tools, and external server status."""
import time
from typing import Any, Dict, List, Optional
from backend.tools.mcp_client import mcp_client
from backend.tools.permissions import tool_permissions
from backend.memory.long_term import long_term_memory


EXTERNAL_INTEGRATIONS = [
    {"name": "email_mcp", "description": "External Email MCP Server", "connected": False, "configured": False},
    {"name": "calendar_mcp", "description": "External Calendar MCP Server", "connected": False, "configured": False},
    {"name": "github_mcp", "description": "External GitHub MCP Server", "connected": False, "configured": False},
    {"name": "web_search_mcp", "description": "External Web Search MCP Server", "connected": False, "configured": False},
]


class ToolRegistry:
    def __init__(self):
        self._cached_mcp_tools: Optional[List[Dict[str, Any]]] = None
        self._cache_time: float = 0.0

    async def list_all_tools(self, force_refresh: bool = False) -> List[Dict[str, Any]]:
        tools: List[Dict[str, Any]] = []
        now = time.monotonic()
        if not force_refresh and self._cached_mcp_tools is not None and (now - self._cache_time) < 60.0:
            tools.extend(self._cached_mcp_tools)
        else:
            try:
                mcp_tools = await mcp_client.list_tools()
                for t in mcp_tools:
                    t["permitted"] = tool_permissions.is_permitted(t["name"])
                    t["requires_approval"] = tool_permissions.requires_approval(t["name"])
                self._cached_mcp_tools = mcp_tools
                self._cache_time = now
                tools.extend(mcp_tools)
            except Exception as exc:
                tools.append(
                    {
                        "name": "local_mcp_status",
                        "description": f"Local MCP server unavailable: {exc}",
                        "server": "local_mcp",
                        "connected": False,
                        "permitted": False,
                    }
                )

        # Built-in Redis-backed tools
        builtin_tools = [
            {
                "name": "create_task",
                "description": "Create a new task in Redis task memory.",
                "server": "builtin_redis",
                "connected": True,
                "permitted": tool_permissions.is_permitted("create_task"),
                "requires_approval": False,
            },
            {
                "name": "list_tasks",
                "description": "List tasks from Redis task memory.",
                "server": "builtin_redis",
                "connected": True,
                "permitted": tool_permissions.is_permitted("list_tasks"),
                "requires_approval": False,
            },
            {
                "name": "retrieve_memory",
                "description": "Search long-term semantic memory in Redis.",
                "server": "builtin_redis",
                "connected": True,
                "permitted": tool_permissions.is_permitted("retrieve_memory"),
                "requires_approval": False,
            },
        ]
        tools.extend(builtin_tools)
        return tools

    def list_external_integrations(self) -> List[Dict[str, Any]]:
        return EXTERNAL_INTEGRATIONS

    async def execute_tool(self, name: str, arguments: Dict[str, Any], approved: bool = False) -> Any:
        if not tool_permissions.is_permitted(name):
            raise PermissionError(f"Tool '{name}' is not permitted.")
        if tool_permissions.requires_approval(name) and not approved:
            raise PermissionError(f"Tool '{name}' requires explicit human approval.")

        if name == "retrieve_memory":
            query = arguments.get("query", "")
            user_id = arguments.get("user_id", "default")
            return await long_term_memory.search_memories(query=query, user_id=user_id)

        if name in {"create_task", "list_tasks"}:
            from backend.services.task_service import task_service
            if name == "create_task":
                return await task_service.create_task(
                    title=arguments.get("title", "Untitled Task"),
                    description=arguments.get("description", ""),
                    user_id=arguments.get("user_id", "default"),
                )
            return await task_service.list_tasks(user_id=arguments.get("user_id", "default"))

        return await mcp_client.call_tool(name, arguments)


tool_registry = ToolRegistry()
