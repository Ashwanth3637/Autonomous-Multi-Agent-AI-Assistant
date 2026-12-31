"""MCP Client for discovering and executing tools via the official MCP SDK."""
import asyncio
import json
import sys
from pathlib import Path
from typing import Any, Dict, List
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from backend.config import settings


class LocalMCPClient:
    def __init__(self):
        self.server_script = str(Path(__file__).resolve().parent / "mcp_server.py")

    def _server_params(self) -> StdioServerParameters:
        return StdioServerParameters(
            command=sys.executable,
            args=["-m", "backend.tools.mcp_server"],
            cwd=str(Path(__file__).resolve().parent.parent.parent),
        )

    async def list_tools(self) -> List[Dict[str, Any]]:
        async with stdio_client(self._server_params()) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                resp = await asyncio.wait_for(
                    session.list_tools(), timeout=settings.TOOL_TIMEOUT_SECONDS
                )
                return [
                    {
                        "name": t.name,
                        "description": t.description or "",
                        "inputSchema": getattr(t, "input_schema", getattr(t, "inputSchema", {})),
                        "server": "local_mcp",
                        "connected": True,
                    }
                    for t in resp.tools
                ]

    async def call_tool(self, name: str, arguments: Dict[str, Any]) -> Any:
        async with stdio_client(self._server_params()) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                result = await asyncio.wait_for(
                    session.call_tool(name, arguments),
                    timeout=settings.TOOL_TIMEOUT_SECONDS,
                )
                texts = [c.text for c in result.content if hasattr(c, "text")]
                combined = "\n".join(texts)
                if getattr(result, "isError", False) or getattr(result, "is_error", False):
                    raise RuntimeError(combined or f"MCP tool '{name}' failed")
                try:
                    return json.loads(combined)
                except Exception:
                    return {"output": combined}


mcp_client = LocalMCPClient()
