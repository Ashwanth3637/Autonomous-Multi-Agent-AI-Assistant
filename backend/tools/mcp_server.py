"""Local MCP Server implemented with the official Python MCP SDK."""
import ast
import operator
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List
from mcp.server.mcpserver import MCPServer
from backend.config import settings
from backend.tools.permissions import tool_permissions

mcp = MCPServer("AutonomousAssistantLocalMCP")

_ALLOWED_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.Mod: operator.mod,
    ast.USub: operator.neg,
}


def _safe_eval(node: ast.AST) -> float:
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.BinOp) and type(node.op) in _ALLOWED_OPS:
        return _ALLOWED_OPS[type(node.op)](_safe_eval(node.left), _safe_eval(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _ALLOWED_OPS:
        return _ALLOWED_OPS[type(node.op)](_safe_eval(node.operand))
    raise ValueError("Unsupported mathematical expression")


@mcp.tool()
def calculate(expression: str) -> Dict[str, Any]:
    """Safely evaluate a mathematical expression (e.g., '25 * 48')."""
    tree = ast.parse(expression.strip(), mode="eval")
    result = _safe_eval(tree.body)
    return {"expression": expression, "result": result}


@mcp.tool()
def get_current_datetime() -> Dict[str, str]:
    """Return the current UTC and local date and time."""
    now_local = datetime.now()
    now_utc = datetime.now(timezone.utc)
    return {
        "local": now_local.isoformat(),
        "utc": now_utc.isoformat(),
        "date": now_local.strftime("%Y-%m-%d"),
        "time": now_local.strftime("%H:%M:%S"),
    }


@mcp.tool()
def read_file(path: str) -> Dict[str, Any]:
    """Read a text file from the approved workspace directory."""
    target = tool_permissions.resolve_safe_path(path)
    if not target.exists():
        raise FileNotFoundError(f"File not found: {path}")
    content = target.read_text(encoding="utf-8")
    return {"path": str(target), "content": content, "size_bytes": len(content.encode("utf-8"))}


@mcp.tool()
def write_file(path: str, content: str) -> Dict[str, Any]:
    """Write text content to a file in the approved workspace directory."""
    target = tool_permissions.resolve_safe_path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    return {"path": str(target), "written_bytes": len(content.encode("utf-8")), "status": "written"}


@mcp.tool()
def search_files(pattern: str = "*") -> Dict[str, Any]:
    """Search for files matching a glob pattern inside the approved workspace."""
    workspace = settings.workspace_path
    matches: List[str] = []
    for p in workspace.rglob(pattern):
        if p.is_file():
            matches.append(str(p.relative_to(workspace)))
    return {"pattern": pattern, "matches": matches[:100], "count": len(matches)}


@mcp.tool()
def generate_report(filename: str, title: str, content: str) -> Dict[str, Any]:
    """Generate a structured Markdown report in the approved workspace."""
    safe_name = filename if filename.endswith(".md") else f"{filename}.md"
    report_body = f"# {title}\n\nGenerated: {datetime.now(timezone.utc).isoformat()}\n\n{content}\n"
    return write_file(safe_name, report_body)


if __name__ == "__main__":
    mcp.run(transport="stdio")
