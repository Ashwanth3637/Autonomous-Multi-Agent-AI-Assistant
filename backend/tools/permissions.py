"""Tool permissions, workspace path sandboxing, and approval checks."""
from pathlib import Path
from typing import Dict
from backend.config import settings

DESTRUCTIVE_TOOLS = {"delete_file", "send_email", "modify_external_record"}


class ToolPermissions:
    def __init__(self):
        self._permissions: Dict[str, bool] = {
            "calculate": True,
            "get_current_datetime": True,
            "read_file": True,
            "write_file": True,
            "search_files": True,
            "create_task": True,
            "list_tasks": True,
            "retrieve_memory": True,
            "generate_report": True,
            "delete_file": False,
        }

    def is_permitted(self, tool_name: str) -> bool:
        return self._permissions.get(tool_name, False)

    def set_permission(self, tool_name: str, allowed: bool) -> None:
        self._permissions[tool_name] = allowed

    def get_all(self) -> Dict[str, bool]:
        return dict(self._permissions)

    def requires_approval(self, tool_name: str) -> bool:
        return tool_name in DESTRUCTIVE_TOOLS

    def resolve_safe_path(self, relative_path: str) -> Path:
        workspace = settings.workspace_path
        target = (workspace / relative_path).resolve()
        if not str(target).startswith(str(workspace)):
            raise PermissionError(f"Access denied: '{relative_path}' is outside the approved workspace.")
        return target


tool_permissions = ToolPermissions()
