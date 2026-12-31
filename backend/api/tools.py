"""MCP Tools, File Download, and Audit Logs API endpoints."""
import time
from typing import Any, Dict
from fastapi import APIRouter, Request, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from backend.tools.tool_registry import tool_registry
from backend.tools.permissions import tool_permissions
from backend.services.audit_service import audit_service

router = APIRouter()


class ToolTestRequest(BaseModel):
    arguments: Dict[str, Any] = {}


@router.get("/tools")
async def list_tools(refresh: bool = False):
    tools = await tool_registry.list_all_tools(force_refresh=refresh)
    external = tool_registry.list_external_integrations()
    return {"tools": tools, "external_integrations": external}


@router.post("/tools/{tool_name}/test")
async def test_tool(tool_name: str, req: ToolTestRequest, request: Request):
    t0 = time.perf_counter()
    try:
        args = dict(req.arguments or {})
        user = getattr(request.state, "user", None)
        if tool_name in {"create_task", "list_tasks", "retrieve_memory"} and user and user.get("id"):
            args["user_id"] = user["id"]
        res = await tool_registry.execute_tool(tool_name, args)
        return {
            "tool": tool_name,
            "status": "success",
            "duration_s": round(time.perf_counter() - t0, 3),
            "result": res,
            "error": None,
        }
    except Exception as exc:
        return {
            "tool": tool_name,
            "status": "failed",
            "duration_s": round(time.perf_counter() - t0, 3),
            "result": None,
            "error": str(exc),
        }


@router.get("/logs")
async def get_logs(limit: int = 100):
    logs = await audit_service.get_logs(limit=limit)
    return {"logs": logs}


@router.get("/files/{filename}/view")
async def view_file(filename: str):
    try:
        target = tool_permissions.resolve_safe_path(filename)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    content = target.read_text(encoding="utf-8", errors="replace")
    return {"filename": target.name, "size_bytes": target.stat().st_size, "content": content}


@router.get("/files/{filename}")
async def download_file(filename: str):
    try:
        target = tool_permissions.resolve_safe_path(filename)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(str(target), filename=target.name)


@router.post("/documents/upload")
async def upload_document(file: UploadFile = File(...), user_id: str = "default"):
    from backend.services.document_service import document_service
    raw = await file.read()
    try:
        doc = await document_service.save_document(file.filename or "upload.txt", raw, user_id=user_id)
        return {"document": doc}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/documents")
async def list_documents(user_id: str = "default"):
    from backend.services.document_service import document_service
    try:
        return {"documents": await document_service.list_documents(user_id=user_id)}
    except Exception as exc:
        return {"documents": [], "error": str(exc)}


@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str):
    from backend.services.document_service import document_service
    deleted = await document_service.delete_document(doc_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"deleted": True, "id": doc_id}
